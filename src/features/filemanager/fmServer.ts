/**
 * The File Manager's local HTTP server: the page, its scripts, and a small JSON API the page calls.
 *
 * Safety, in layers (see docs/file-manager):
 *   - listens on 127.0.0.1 only and refuses foreign Host / Origin headers (guardLocalRequest);
 *   - every /api call needs this session's secret token, which only the page this server hands out contains;
 *   - writes must be JSON (a web page on another site can't send that without a CORS check, which fails);
 *   - request bodies are limited to 1 MB;
 *   - the page is served with a strict Content-Security-Policy, and file previews with `sandbox`;
 *   - permanent deletion needs an explicit `confirm: true`.
 * Local programs running as the same user can still read the page (and so the token): this is a tool for one
 * person's own computer, not a boundary between users.
 */
import { createHash, randomBytes, timingSafeEqual } from "crypto";
import { existsSync, promises as fsp, readFileSync, realpathSync } from "fs";
import * as nodePath from "path";
import { gunzip } from "zlib";
import {
  guardLocalRequest,
  readClipboardTextSync,
  writeClipboardSync,
} from "../../localGuard";
import { injectGameMasterFx } from "../../shared/gameMasterFx";
import {
  absolutePath,
  assertCreatable,
  assertFolder,
  createContext,
  pathApi,
  type FmContext,
  type FmContextOptions,
  type FmHandler,
} from "./fmCore";
import { checkOperations } from "./fmCheckOps";
import { editorOperations } from "./fmEditor";
import { permsOperations } from "./fmPermsOps";
import { aboutOperations } from "./fmAboutOps";
import { planSetup, setupOptions } from "./fmSetup";
import { themeOperations } from "./fmThemes";
import { infoOperations } from "./fmInfoOps";
import { planOperations } from "./fmPlanOps";
import { compareOperations } from "./fmCompare";
import { workspaceOperations } from "./fmWorkspaces";
import { actionOperations } from "./fmActions";
import {
  hostedPageResponse,
  hostedSessionFor,
  hostedStudioOperations,
} from "./fmHostedStudios";
import {
  cliUtilsDir,
  cliUtilsOperations,
  ensureCliUtilsFolder,
  findCliSourceRoot,
} from "./fmCliUtils";
import {
  LAZY_OPERATIONS,
  getLoadedBionicModule,
  getLoadedOllamaModule,
  loadBionicModule,
  loadDbFrameModule,
  loadDbStateModule,
  loadOllamaModule,
  loadPhononModule,
} from "./fmLazyOps";
import type { HostedPeer, HostedSession } from "../../simplegui_host";
import {
  calculateFolderSizes,
  entryFor,
  listFolder,
  listPlacesAsync,
  previewFile,
  propertiesOf,
  searchFolder,
} from "./fmList";
import { clipboardOperations } from "./fmClipboardOps";
import { qrOperations } from "./fmQr";
import { startRenames, startTransfer } from "./fmFileOps";
import {
  MEDIA_MIME,
  fileResponse,
  imagePreviewFor,
  isVideoThumbName,
  thumbnailFor,
  videoThumbnailFor,
} from "./fmQuickLook";
import { clearHistory, loadHistory } from "./fmOpHistory";
import {
  bulkRename,
  copyItems,
  findConflicts,
  makeFile,
  makeFolder,
  moveItems,
  relocate,
  renameItem,
} from "./fmOps";
import { makeSqliteFile } from "./fmNewSqlite";
import {
  overview,
  previewConvert,
  startConvert,
  startInstall,
  openToolWebsite,
} from "./fmBatch";
import { analyzeMergeCompatibility, probeMediaStreams } from "./fmConvMerge";
import { resolveTool } from "./fmToolDetect";
import { openItem, revealItem } from "./fmOpen";
import { openViaAssociation, openWithOperations } from "./fmOpenWith";
import {
  FmError,
  classify,
  cleanName,
  describeFsError,
  parseTypedPath,
  extensionOf,
  isDocumentPackageName,
  isSameOrInside,
  uniqueName,
  validateName,
} from "./fmPaths";
import {
  addRecent,
  clearRecents,
  loadSettings,
  pruneRecents,
  removeRecent,
  updateSettings,
} from "./fmSettings";
import { windowOperations } from "./fmWindow";
import {
  createWatchHub,
  folderWatchOperations,
  type WatchSocketData,
} from "./fmFolderWatch";
import { paneGitOperations } from "./fmPaneGit";
import {
  MAX_INPUT_BYTES,
  clampSize,
  createTerminalHub,
  shellFolder,
  terminalSupported,
  type TerminalSession,
} from "./fmTerminal";
import {
  deleteFromTrash,
  deletePermanently,
  listTrash,
  moveToTrash,
  restoreFromTrash,
} from "./fmTrash";
import {
  archiveExtensionOf,
  createZip,
  extractArchive,
  extractItems,
  extractZip,
  isExtractableName,
} from "./fmZip";

/** Application identifier for the File Manager studio. */
export const APP_ID = "file_manager_studio";
/** The product name: the window title, the page title and the health answer. */
export const APP_NAME = "Codecaine File Manager";
/** Semantic version string of the File Manager application. */
export const APP_VERSION = "1.3.0";
/** Maximum allowed byte size for JSON API request bodies (1 MiB). */
export const MAX_BODY_BYTES = 1024 * 1024;
/** Maximum allowed byte size for external drag-and-drop file uploads (32 MiB, matching `maxRequestBodySize`). */
export const MAX_UPLOAD_DROP_BYTES = 32 * 1024 * 1024;
const MAX_RAW_BYTES = 100 * 1024 * 1024;

/** Configuration options for starting the local File Manager HTTP and WebSocket server. */
export interface FileManagerServerOptions {
  port?: number;
  host?: string;
  /** Overrides for tests: home folder, data folder, platform, program launcher. */
  context?: FmContextOptions;
  /** Use a fixed token (tests). Normally a random one is made. */
  token?: string;
  /** Folder to open first, instead of the last one used. */
  startPath?: string;
  /** Terminal CWD polling interval in ms (defaults to `FM_TERMINAL_CWD_POLL_MS` or `1000`). */
  cwdPollMs?: number;
}

/** Resolves the filesystem directory containing the File Manager's static HTML, CSS, and JS assets. */
export function getFileManagerAssetsDir(): string {
  const candidates = [
    nodePath.join(import.meta.dir, "..", "resources", "file_manager"),
    nodePath.join(
      import.meta.dir,
      "..",
      "..",
      "..",
      "resources",
      "file_manager",
    ),
    nodePath.join(process.cwd(), "resources", "file_manager"),
  ];
  return (
    candidates.find((d) => existsSync(nodePath.join(d, "index.html"))) ??
    candidates[0]!
  );
}

const CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "media-src 'self' blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join("; ");

/**
 * The page's policy. It may open a WebSocket to its own address only (for the terminal; `host` was checked by the
 * loopback guard), and the terminal library may add style elements that carry this response's one-time `nonce`.
 */
function pageCsp(host: string, nonce: string): string {
  const withNonce = CSP.replace(
    "style-src 'self'",
    `style-src 'self' 'nonce-${nonce}'`,
  );
  const alt = alternateOrigin(host);
  const framed = alt ? `${withNonce}; frame-src ${alt}` : withNonce;
  return /^[\w.:[\]-]+$/.test(host)
    ? framed.replace("connect-src 'self'", `connect-src 'self' ws://${host}`)
    : framed;
}

/** The other spelling of this loopback address. A page there is a different origin, so it can't read this page (or its token). */
export function alternateOrigin(host: string): string | null {
  const m = /^(127\.0\.0\.1|localhost)(:\d+)?$/i.exec(host);
  if (!m) return null;
  return `http://${m[1]!.toLowerCase() === "localhost" ? "127.0.0.1" : "localhost"}${m[2] ?? ""}`;
}

/**
 * Small self-contained web apps from resources/ that the Power tools show in a frame. Each runs on the other loopback
 * spelling (a separate origin that can't read this page or its token), with its own policy: these pages need inline
 * scripts, and load fonts, icons and libraries from a few named CDNs.
 */
export interface EmbeddedApp {
  dir: string;
  script: string[];
  style: string[];
  font: string[];
  img: string[];
  frame: string[];
  connect: string[];
  /** Hide the "back to the hub" links the standalone app has, which would load this File Manager into the frame. */
  hideCss: string;
  /** The graphing calculator turns the formulas you type into functions. Safe here: its own origin holds nothing to steal. */
  evalFormulas?: boolean;
}

const gameEmbed = (dir: string): EmbeddedApp => ({
  dir,
  script: ["https://cdn.tailwindcss.com", "https://cdnjs.cloudflare.com"],
  style: ["https://fonts.googleapis.com", "https://cdnjs.cloudflare.com"],
  font: ["https://fonts.gstatic.com", "https://cdnjs.cloudflare.com"],
  img: [],
  frame: [],
  connect: [],
  hideCss: "",
});

/** Registry of self-contained embedded web apps and games served on the alternate loopback origin. */
export const EMBEDDED_APPS: Record<string, EmbeddedApp> = {
  calc: {
    dir: "universal_calculator",
    script: ["https://cdn.jsdelivr.net"],
    style: ["https://cdn.jsdelivr.net", "https://fonts.googleapis.com"],
    font: ["https://cdn.jsdelivr.net", "https://fonts.gstatic.com"],
    img: [],
    frame: [],
    connect: [],
    hideCss: ".hub-button{display:none!important}.brand{pointer-events:none}",
    evalFormulas: true,
  },
  timer: {
    dir: "interval_timer",
    script: ["https://cdnjs.cloudflare.com"],
    style: ["https://fonts.googleapis.com", "https://cdnjs.cloudflare.com"],
    font: ["https://fonts.gstatic.com", "https://cdnjs.cloudflare.com"],
    img: ["https://img.youtube.com", "https://i.ytimg.com"],
    frame: [],
    connect: ["https://cdnjs.cloudflare.com"],
    hideCss: ".hub-return-btn{display:none!important}",
  },
  paint: {
    dir: "paint",
    script: [],
    style: ["https://fonts.googleapis.com"],
    font: ["https://fonts.gstatic.com"],
    img: [],
    frame: [],
    connect: [],
    hideCss: ".hub-return-btn{display:none!important}",
  },
  balatro: gameEmbed("balatro"),
  blackjack: gameEmbed("blackjack"),
  breakout: gameEmbed("breakout"),
  codecaine_bros: gameEmbed("codecaine_bros"),
  connect4: gameEmbed("connect4"),
  dr_codecaine: gameEmbed("dr_codecaine"),
  flappy_bird: gameEmbed("flappy_bird"),
  frogger: gameEmbed("frogger_studio"),
  lolo: gameEmbed("lolo"),
  math_munchers: gameEmbed("math_munchers"),
  maze_generator: gameEmbed("maze_generator"),
  minesweeper: gameEmbed("minesweeper"),
  pacman: gameEmbed("pacman"),
  poker: gameEmbed("poker"),
  pong: gameEmbed("pong"),
  rat_screw: gameEmbed("rat_screw"),
  rodents_revenge: gameEmbed("rodents_revenge"),
  skifree: gameEmbed("skifree"),
  snake: gameEmbed("snake_studio"),
  tetris: gameEmbed("tetris_studio"),
  tictactoe: gameEmbed("tictactoe"),
  typing: gameEmbed("typing_studio"),
  word_search: gameEmbed("word_search"),
  yahtzee: gameEmbed("yahtzee"),
  jezzball: gameEmbed("jezzball"),
  chips_challenge: gameEmbed("chips_challenge"),
  pipe_dream: gameEmbed("pipe_dream"),
  solitaire: gameEmbed("solitaire"),
  pinball: gameEmbed("pinball"),
  asteroids: gameEmbed("asteroids"),
  space_invaders: gameEmbed("space_invaders"),
  bomberman: gameEmbed("bomberman"),
  missile_command: gameEmbed("missile_command"),
  qbert: gameEmbed("qbert"),
  centipede: gameEmbed("centipede"),
  artillery: gameEmbed("artillery"),
  pool: gameEmbed("pool"),
  lunar_lander: gameEmbed("lunar_lander"),
  cyber2048: gameEmbed("cyber2048"),
  sokoban: gameEmbed("sokoban"),
  reversi_checkers: gameEmbed("reversi_checkers"),
  uno: gameEmbed("uno"),
  bowling: gameEmbed("bowling"),
  darts: gameEmbed("darts"),
  bejeweled: gameEmbed("bejeweled"),
  balloon_fight: gameEmbed("balloon_fight"),
  marble_madness: gameEmbed("marble_madness"),
  mappy: gameEmbed("mappy"),
  cyber_maker: gameEmbed("cyber_maker"),
  lemmings: gameEmbed("lemmings"),
  lode_runner: gameEmbed("lode_runner"),
  chuchu_rocket: gameEmbed("chuchu_rocket"),
  rampart: gameEmbed("rampart"),
  qix: gameEmbed("qix"),
  magical_drop: gameEmbed("magical_drop"),
  peggle: gameEmbed("peggle"),
  memory_match: gameEmbed("memory_match"),
  vampire_survivors: gameEmbed("vampire_survivors"),
  game_show: gameEmbed("game_show"),
  slots: gameEmbed("slots"),
};

function embeddedCsp(app: EmbeddedApp, host: string): string {
  const own = `http://${host}`;
  const alt = alternateOrigin(host);
  const list = (items: string[]) => (items.length ? ` ${items.join(" ")}` : "");
  return [
    "default-src 'none'",
    `script-src 'self' 'unsafe-inline'${app.evalFormulas ? " 'unsafe-eval'" : ""}${list(app.script)}`,
    `style-src 'self' 'unsafe-inline'${list(app.style)}`,
    `font-src 'self' data:${list(app.font)}`,
    `img-src 'self' data: blob:${list(app.img)}`,
    "media-src 'self' data: blob:",
    `connect-src 'self'${list(app.connect)}`,
    `frame-src 'self'${list(app.frame)}`,
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "base-uri 'self'",
    "form-action 'none'",
    `frame-ancestors ${alt ?? "'none'"} ${own}`,
  ].join("; ");
}

/**
 * Links to other sites inside an embedded app (the timer's YouTube and music links) can't open from a frame in the desktop
 * window: a native window has no tab to open them in. The app sends the address up to the File Manager page instead, which
 * asks the server to open it in the system browser. Only the address is sent (never anything secret), and the page checks
 * it again before opening it.
 */
const LINK_BRIDGE =
  `<script>(function(){` +
  `try{var _ls=window.localStorage;_ls.getItem("__fm__")}catch(e){var _m={};var _p={getItem:function(k){return Object.prototype.hasOwnProperty.call(_m,k)?_m[k]:null},setItem:function(k,v){_m[k]=String(v)},removeItem:function(k){delete _m[k]},clear:function(){_m={}},key:function(i){return Object.keys(_m)[i]||null},get length(){return Object.keys(_m).length}};try{Object.defineProperty(window,"localStorage",{value:_p,configurable:true,writable:true})}catch(_){}try{Object.defineProperty(Window.prototype,"localStorage",{get:function(){return _p},configurable:true})}catch(_){}}` +
  `var _acs=[];var _trackAc=function(ac){if(ac&&_acs.indexOf(ac)===-1)_acs.push(ac);return ac};` +
  `try{if(typeof AudioNode!=="undefined"&&AudioNode.prototype&&AudioNode.prototype.connect){var _origConn=AudioNode.prototype.connect;AudioNode.prototype.connect=function(){try{_trackAc(this.context)}catch(_){}return _origConn.apply(this,arguments)}}}catch(_){}` +
  `var _wrapAc=function(Orig){if(!Orig)return Orig;var W=function(){var inst=new(Function.prototype.bind.apply(Orig,[null].concat(Array.prototype.slice.call(arguments))))();return _trackAc(inst)};W.prototype=Orig.prototype;return W};` +
  `try{if(window.AudioContext)window.AudioContext=_wrapAc(window.AudioContext);if(window.webkitAudioContext)window.webkitAudioContext=_wrapAc(window.webkitAudioContext)}catch(_){}` +
  `window.__fmSilenceAll=function(){try{if(window.AudioEngine&&typeof window.AudioEngine.stopMusic==="function")window.AudioEngine.stopMusic();if(window.sound&&typeof window.sound.stopBGM==="function")window.sound.stopBGM();if(window.sfx&&typeof window.sfx.stopBGM==="function")window.sfx.stopBGM()}catch(_){}for(var i=0;i<_acs.length;i++){try{_acs[i].suspend()}catch(_){}try{_acs[i].close()}catch(_){}}try{var m=document.querySelectorAll("audio,video");for(var j=0;j<m.length;j++){try{m[j].pause();m[j].src=""}catch(_){}}}catch(_){}try{if(window.speechSynthesis)window.speechSynthesis.cancel()}catch(_){}};` +
  `window.addEventListener("message",function(e){if(e.data&&typeof e.data==="object"&&e.data.fmStopGame){window.__fmSilenceAll()}});` +
  `var _applyFmTheme=function(t){if(!t||typeof t!=="object")return;var r=document.documentElement;var s=t.scheme||"dark";var v=t.vars||{};r.dataset.theme=s;r.dataset.palette=t.palette||"";r.style.colorScheme=s;for(var k in v){if(Object.prototype.hasOwnProperty.call(v,k))r.style.setProperty("--"+k,v[k])}if(v.bg){r.style.setProperty("--surface",v.panel||v.bg);r.style.setProperty("--surface-2",v["surface-elevated"]||v.panel||v.bg);r.style.setProperty("--surface-3",v["surface-sunken"]||v.bg);r.style.setProperty("--line",v.border||"#384252");r.style.setProperty("--line-strong",v["border-strong"]||v.border||"#526075");r.style.setProperty("--accent-strong",v.accent||"#38bdf8");r.style.setProperty("--bg-base",v.bg);r.style.setProperty("--bg-surface",v.panel||v.bg);r.style.setProperty("--bg-card",v["surface-elevated"]||v.panel||v.bg);r.style.setProperty("--bg-card-hover",v.hover||v.panel||v.bg);r.style.setProperty("--border-highlight",v["border-strong"]||v.border||"#526075");r.style.setProperty("--text-primary",v.text||"#f8fafc");r.style.setProperty("--text-secondary",v.muted||v.text||"#94a3b8");r.style.setProperty("--text-tertiary",v.muted||"#64748b");r.style.setProperty("--bg-dark",v["surface-sunken"]||v.bg);r.style.setProperty("--panel-bg",v.panel||v.bg);r.style.setProperty("--panel-border",v.border||"#384252");r.style.setProperty("--accent-blue",v.accent||"#38bdf8");r.style.setProperty("--accent-purple",v.selected||v.accent||"#a855f7");r.style.setProperty("--text-main",v.text||"#f8fafc");r.style.setProperty("--text-muted",v.muted||"#94a3b8");r.style.setProperty("--active-tool-border",v.accent||"#38bdf8")}var st=document.getElementById("fm-embedded-theme");if(!st&&document.head){st=document.createElement("style");st.id="fm-embedded-theme";document.head.appendChild(st)}if(st&&v.bg){st.textContent=":root,body{background-color:"+v.bg+";color:"+(v.text||"inherit")+"}.top-bar,.left-toolbar,.right-sidebar,.status-bar{background:"+(v.panel||v.bg)+" !important;border-color:"+(v.border||"transparent")+" !important;color:"+(v.text||"inherit")+" !important}.workspace{background:"+(v["surface-sunken"]||v.bg)+" !important}"}var tb=document.getElementById("themeToggle");if(tb)tb.textContent=s==="light"?"Dark":"Light"};` +
  `window.addEventListener("message",function(e){if(e.data&&typeof e.data==="object"&&e.data.fmTheme){_applyFmTheme(e.data.fmTheme)}});` +
  `window.addEventListener("DOMContentLoaded",function(){try{if(window.parent&&window.parent!==window)window.parent.postMessage({fmRequestTheme:true},"*")}catch(_){}});` +
  `window.addEventListener("pagehide",window.__fmSilenceAll);window.addEventListener("beforeunload",window.__fmSilenceAll);` +
  `document.addEventListener("visibilitychange",function(){try{for(var i=0;i<_acs.length;i++){if(document.hidden)_acs[i].suspend();else if(_acs[i].state==="suspended")_acs[i].resume()}}catch(_){}});` +
  `var _origFetch=window.fetch;if(typeof _origFetch==="function"){window.fetch=function(input,init){var u=typeof input==="string"?input:(input&&input.url)||"";if(/(^|\\/)api\\/(state|scores| telemetry)\\b/.test(u)){return Promise.resolve(new Response(JSON.stringify({ok:true,status:"ok",highScore:0}),{status:200,headers:{"Content-Type":"application/json"}}))}return _origFetch.apply(this,arguments)}}` +
  `var send=function(u){try{parent.postMessage({fmOpenLink:String(u)},"*")}catch(e){}};` +
  `var abs=function(u){try{var x=new URL(u,location.href);return(x.protocol==="http:"||x.protocol==="https:")&&x.origin!==location.origin?x.href:null}catch(e){return null}};` +
  `document.addEventListener("click",function(e){var closeBtn=e.target&&e.target.closest&&e.target.closest("#btnHub,.hub-return-btn,[data-close-game],a[href='/']");if(closeBtn&&window.parent&&window.parent!==window){e.preventDefault();e.stopPropagation();window.__fmSilenceAll();try{parent.postMessage({fmCloseGame:true},"*")}catch(_){}return}var a=e.target&&e.target.closest&&e.target.closest("a[href]");if(!a||e.defaultPrevented||e.button>1)return;var u=abs(a.getAttribute("href"));if(u){e.preventDefault();send(u)}},true);` +
  `document.addEventListener("click",function(){try{window.focus();setTimeout(function(){var el=document.activeElement;if(el&&el.tagName==="BUTTON"&&(el.offsetParent===null||document.querySelector("canvas"))){try{el.blur()}catch(_){}}window.focus()},0)}catch(e){}},false);` +
  `window.addEventListener("load",function(){setTimeout(function(){try{window.dispatchEvent(new Event("resize"));window.focus()}catch(e){}},32);setTimeout(function(){try{window.dispatchEvent(new Event("resize"))}catch(e){}},160)});` +
  `var _f11Down=false;window.addEventListener("blur",function(){_f11Down=false});window.addEventListener("keydown",function(e){if(!window.parent||window.parent===window)return;var mod=e.ctrlKey||e.metaKey;var k=(e.key||"").toLowerCase();if((mod&&!e.altKey&&!e.shiftKey&&(k==="q"||k==="w"||e.code==="KeyQ"||e.code==="KeyW"))||(e.altKey&&!mod&&!e.shiftKey&&(e.key==="F4"||e.code==="F4"||k==="q"||k==="w"||e.code==="KeyQ"||e.code==="KeyW"))){e.preventDefault();e.stopPropagation();if(!e.repeat&&!e.isComposing){try{window.top.postMessage({fmCloseApp:true},"*")}catch(_){}if(window.parent!==window.top){try{parent.postMessage({fmCloseApp:true},"*")}catch(_){}}}return}var isF11=e.key==="F11"||e.code==="F11"||e.key==="\\uF70E"||e.key==="SunF36"||e.keyCode===122||e.which===122;if(isF11||(mod&&e.shiftKey&&!e.altKey&&(k==="u"||e.code==="KeyU"))||(e.ctrlKey&&e.metaKey&&!e.altKey&&(k==="f"||e.code==="KeyF"))||(e.altKey&&!mod&&!e.shiftKey&&(e.code==="Digit8"||e.key==="8"))){if(isF11)_f11Down=true;e.preventDefault();e.stopPropagation();if(!e.repeat){try{parent.postMessage({fmToggleExpand:true},"*")}catch(_){}}return}_f11Down=false;if(mod&&!e.altKey&&!e.shiftKey&&(k==="k"||e.code==="KeyK")){e.preventDefault();e.stopPropagation();try{parent.postMessage({fmFilterTools:true},"*")}catch(_){}return}if(mod&&!e.altKey&&!e.shiftKey&&(k==="c"||e.code==="KeyC")){var t="";var el=e.target;if(el&&(el.tagName==="INPUT"||el.tagName==="TEXTAREA")&&el.type!=="password"&&typeof el.selectionStart==="number"&&typeof el.selectionEnd==="number"&&el.selectionEnd>el.selectionStart){t=String(el.value||"").slice(el.selectionStart,el.selectionEnd)}else if(typeof window.getSelection==="function"){var s=window.getSelection();if(s&&!s.isCollapsed)t=s.toString()}if(t){e.preventDefault();try{parent.postMessage({fmCopyText:t},"*")}catch(_){}return}}},true);` +
  `window.addEventListener("keydown",function(e){if(!window.parent||window.parent===window)return;if(e.key==="Escape"&&!e.defaultPrevented&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.shiftKey){if(document.querySelector&&document.querySelector(".sgd-container,.modal-backdrop.active,.modal-overlay.open,.modal-overlay.active,dialog[open]"))return;e.preventDefault();try{parent.postMessage({fmEscapeExpand:true},"*")}catch(_){}}},false);` +
  `window.addEventListener("keyup",function(e){if(!window.parent||window.parent===window)return;var isF11=e.key==="F11"||e.code==="F11"||e.key==="\\uF70E"||e.key==="SunF36"||e.keyCode===122||e.which===122;if(!isF11)return;if(_f11Down){_f11Down=false;e.preventDefault();e.stopPropagation();return}e.preventDefault();e.stopPropagation();try{parent.postMessage({fmToggleExpand:true},"*")}catch(_){}},true);` +
  `if(window.parent&&window.parent!==window){try{var _reqFs=function(){try{parent.postMessage({fmToggleExpand:true},"*")}catch(_){}return Promise.resolve()};var _exitFs=function(){try{parent.postMessage({fmEscapeExpand:true},"*")}catch(_){}return Promise.resolve()};if(typeof Element!=="undefined"&&Element.prototype){Element.prototype.requestFullscreen=_reqFs;Element.prototype.webkitRequestFullscreen=_reqFs}if(typeof Document!=="undefined"&&Document.prototype){Document.prototype.exitFullscreen=_exitFs;Document.prototype.webkitExitFullscreen=_exitFs}}catch(_){}}` +
  `window.open=function(u){var x=u&&abs(u);if(x)send(x);return null}})();</script>`;

const EMBED_TYPES: Record<string, string> = {
  html: "text/html; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  css: "text/css; charset=utf-8",
  svg: "image/svg+xml",
  json: "application/json; charset=utf-8",
  png: "image/png",
  gif: "image/gif",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  woff2: "font/woff2",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  ogg: "audio/ogg",
};

/** A WebSocket that carries one hosted tool's page <-> program messages (see fmHostedStudios.ts). */
interface HostedSocketData {
  kind: "hosted";
  session: HostedSession;
  peer?: HostedPeer;
}

interface TerminalSocketData {
  cwd: string;
  cols: number;
  rows: number;
  session?: TerminalSession;
  /** Watches the shell's folder and tells the page when `cd` moves it. */
  watch?: { check: () => void; stop: () => void };
}

const MIME: Record<string, string> = {
  js: "text/javascript; charset=utf-8",
  css: "text/css; charset=utf-8",
  svg: "image/svg+xml",
  png: "image/png",
  html: "text/html; charset=utf-8",
  json: "application/json; charset=utf-8",
};

const RAW_MIME: Record<string, string> = {
  png: "image/png",
  apng: "image/apng",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  jfif: "image/jpeg",
  pjpeg: "image/jpeg",
  pjp: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  bmp: "image/bmp",
  svg: "image/svg+xml",
  svgz: "image/svg+xml",
  ico: "image/x-icon",
  avif: "image/avif",
};

const FONT_MIME: Record<string, string> = {
  ttf: "font/ttf",
  otf: "font/otf",
  woff: "font/woff",
  woff2: "font/woff2",
  ttc: "font/collection",
  eot: "application/vnd.ms-fontobject",
};

const secureHeaders = (
  extra: Record<string, string> = {},
): Record<string, string> => ({
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Cache-Control": "no-store",
  ...extra,
});

function tokenMatches(given: string | null, token: string): boolean {
  if (!given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}

type Handler = FmHandler;

/** The API: one entry per operation. Each takes the JSON body and returns the JSON answer. */
const operations: Record<string, Handler> = {
  async places(ctx) {
    const places = await listPlacesAsync(ctx);
    const trash = await listTrash(ctx);
    const cliDir = ensureCliUtilsFolder(ctx);
    const cliSource = findCliSourceRoot()?.cliDir ?? "";
    return {
      ...places,
      cliUtilsDir: cliDir,
      cliAppsDir: cliSource,
      trash: { count: trash.count },
      settings: await loadSettings(ctx),
    };
  },
  async list(ctx, b) {
    if (
      typeof b.path === "string" &&
      pathApi(ctx).resolve(b.path) === pathApi(ctx).resolve(cliUtilsDir(ctx))
    ) {
      ensureCliUtilsFolder(ctx);
    }
    return await listFolder(ctx, b.path, { showHidden: b.showHidden === true });
  },
  async props(ctx, b) {
    return { properties: await propertiesOf(ctx, b.paths) };
  },
  async foldersizes(ctx, b) {
    return await calculateFolderSizes(ctx, b.paths);
  },
  async mkdir(ctx, b) {
    return await makeFolder(ctx, b.parent, b.name);
  },
  async newfile(ctx, b) {
    if (typeof b.content === "string" && b.content.length > 5_000_000) {
      throw new FmError("TOO_LARGE", "That file content is too large.");
    }
    const content = typeof b.content === "string" ? b.content : "";
    return await makeFile(ctx, b.parent, b.name, content);
  },
  async newsqlite(ctx, b) {
    return await makeSqliteFile(ctx, b.parent, b.name, {
      template: b.template,
      saveProfile: b.saveProfile,
      connectionName: b.connectionName,
    });
  },
  async rename(ctx, b) {
    return await renameItem(ctx, b.path, b.name);
  },
  async relocate(ctx, b) {
    return { results: await relocate(ctx, b.pairs) };
  },
  async conflicts(ctx, b) {
    return await findConflicts(ctx, b.sources, b.dest);
  },
  async copy(ctx, b) {
    return { results: await copyItems(ctx, b.sources, b.dest, b.policy) };
  },
  async move(ctx, b) {
    return { results: await moveItems(ctx, b.sources, b.dest, b.policy) };
  },
  async trash(ctx, b) {
    return { results: await moveToTrash(ctx, b.paths) };
  },
  async "trash/list"(ctx) {
    return await listTrash(ctx);
  },
  async "trash/restore"(ctx, b) {
    return { results: await restoreFromTrash(ctx, b.ids) };
  },
  async "trash/delete"(ctx, b) {
    if (b.confirm !== true)
      throw new FmError(
        "NEEDS_CONFIRM",
        "Deleting from the Recycle Bin is permanent and needs to be confirmed.",
      );
    return await deleteFromTrash(ctx, Array.isArray(b.ids) ? b.ids : undefined);
  },
  async delete(ctx, b) {
    if (b.confirm !== true)
      throw new FmError(
        "NEEDS_CONFIRM",
        "Deleting for good needs to be confirmed.",
      );
    return { results: await deletePermanently(ctx, b.paths) };
  },
  async search(ctx, b) {
    return await searchFolder(ctx, b.path, b.query, {
      showHidden: b.showHidden === true,
      kind: typeof b.kind === "string" ? b.kind : undefined,
    });
  },
  async "recent/add"(ctx, b) {
    const entry = await entryFor(ctx, b.path);
    if (entry.isDir)
      throw new FmError("BAD_REQUEST", "Only files are listed under Recent.");
    return { settings: await addRecent(ctx, entry.path) };
  },
  async "recent/remove"(ctx, b) {
    return { settings: await removeRecent(ctx, absolutePath(ctx, b.path)) };
  },
  async "recent/clear"(ctx) {
    return { settings: await clearRecents(ctx) };
  },
  async "recent/prune"(ctx) {
    return await pruneRecents(ctx);
  },
  async entry(ctx, b) {
    return { entry: await entryFor(ctx, b.path) };
  },
  async preview(ctx, b) {
    return { preview: await previewFile(ctx, b.path) };
  },
  async open(ctx, b) {
    // A program the person chose for this kind of file comes first.
    const confirmMismatch = b.confirmMismatch === true;
    const result =
      (b.ignoreAssociation === true
        ? null
        : await openViaAssociation(ctx, b.path, confirmMismatch)) ??
      (await openItem(ctx, b.path, b.confirmProgram === true, confirmMismatch));
    await addRecent(ctx, result.opened).catch(() => {});
    return result;
  },
  async reveal(ctx, b) {
    return await revealItem(ctx, b.path);
  },
  async zip(ctx, b) {
    return await createZip(ctx, b.paths, b.name);
  },
  async unzip(ctx, b) {
    if (
      typeof b.path === "string" &&
      isExtractableName(b.path) &&
      archiveExtensionOf(b.path) !== "zip"
    ) {
      return await extractArchive(ctx, b.path, b.dest);
    }
    return await extractZip(ctx, b.path, b.dest);
  },
  async extract(ctx, b) {
    const paths = Array.isArray(b.paths)
      ? b.paths
      : typeof b.path === "string"
        ? [b.path]
        : [];
    const mode = b.mode === "smart" ? "smart" : "subfolder";
    return await extractItems(ctx, paths, b.dest, undefined, mode);
  },
  async bulkrename(ctx, b) {
    return await bulkRename(ctx, b.folder, b.names, b.spec, b.apply === true);
  },
  async "tools/overview"(ctx, b) {
    return await overview(ctx, b.paths);
  },
  async "media/probe"(ctx, b) {
    if (!Array.isArray(b.paths)) {
      throw new FmError("BAD_REQUEST", "Provide a list of media file paths.");
    }
    if (b.paths.length > 100) {
      throw new FmError("TOO_MANY", "Probe at most 100 media files at once.");
    }
    const resolved: string[] = [];
    for (const raw of b.paths) {
      if (typeof raw !== "string" || !raw.trim()) continue;
      const p = absolutePath(ctx, raw);
      const st = await fsp.stat(p).catch(() => null);
      if (st?.isFile()) resolved.push(p);
    }
    const clips = await probeMediaStreams(
      resolveTool(ctx, "ffmpeg", "ffprobe"),
      resolved,
    );
    return {
      clips,
      compatibility: analyzeMergeCompatibility(clips),
    };
  },
  async "tools/website"(ctx, b) {
    return await openToolWebsite(ctx, b.tool, b.manager === true);
  },
  async "tools/run"(ctx, b) {
    return {
      job: await startConvert(ctx, {
        action: b.action,
        paths: b.paths,
        options: b.options,
        outputDir: b.outputDir,
        pattern: b.pattern,
      }),
    };
  },
  async "tools/preview"(ctx, b) {
    return await previewConvert(ctx, {
      action: b.action,
      paths: b.paths,
      options: b.options,
      outputDir: b.outputDir,
      pattern: b.pattern,
    });
  },
  async "tools/setup/options"(ctx) {
    return await setupOptions(ctx);
  },
  async "tools/setup"(ctx, b) {
    if (b.confirm !== true)
      throw new FmError("NEEDS_CONFIRM", "Installing needs your confirmation.");
    return await planSetup(ctx, { tools: b.tools, manager: b.manager });
  },
  async "tools/install"(ctx, b) {
    if (b.confirm !== true)
      throw new FmError("NEEDS_CONFIRM", "Installing needs your confirmation.");
    return { job: startInstall(ctx, b.tools) };
  },
  async "jobs/list"(ctx) {
    return { jobs: ctx.jobs.list() };
  },
  async "jobs/cancel"(ctx, b) {
    return { cancelled: ctx.jobs.cancel(String(b.id ?? "")) };
  },
  async "fileops/start"(ctx, b) {
    if (b.mode === "rename") return { job: await startRenames(ctx, b.items) };
    if (b.mode !== "copy" && b.mode !== "move")
      throw new FmError("BAD_REQUEST", "Choose copy, move or rename.");
    return {
      job: await startTransfer(ctx, b.mode, b.sources, b.dest, b.policy),
    };
  },
  async "jobs/retry"(ctx, b) {
    const job = ctx.jobs.retry(String(b.id ?? ""));
    if (!job)
      throw new FmError(
        "NOTHING_TO_RETRY",
        "There is nothing left to retry in that operation.",
      );
    return { job };
  },
  async "fileops/history"(ctx) {
    return {
      entries: (
        await loadHistory(ctx, new Set(ctx.jobs.list().map((j) => j.id)))
      ).reverse(),
    };
  },
  async "fileops/history/clear"(ctx) {
    return { removed: await clearHistory(ctx) };
  },
  async "jobs/clear"(ctx) {
    return { removed: ctx.jobs.clearFinished() };
  },
  async settings(ctx, b) {
    return {
      settings:
        b.set && typeof b.set === "object"
          ? await updateSettings(ctx, b.set)
          : await loadSettings(ctx),
    };
  },
  async typedpath(ctx, b) {
    const cwd = typeof b.cwd === "string" && b.cwd ? b.cwd : ctx.home;
    const path = parseTypedPath(
      typeof b.text === "string" ? b.text : "",
      cwd,
      ctx.home,
      ctx.platform,
    );
    if (!path)
      throw new FmError(
        "BAD_PATH",
        typeof b.text === "string" && /^\s*["']?file:/i.test(b.text)
          ? "That file:// address doesn't point to a place on this computer. It should look like file:///Users/you/Documents."
          : "Type a folder location, like ~/Documents.",
      );
    const st = await fsp.stat(path).catch(() => null);
    return { path, exists: !!st, isDir: !!st?.isDirectory() };
  },
  async copytext(ctx, b) {
    if (typeof b.text !== "string" || b.text.length > 100_000)
      throw new FmError("BAD_REQUEST", "Nothing to copy.");
    return {
      copied: ctx.clipboard.writeText
        ? ctx.clipboard.writeText(b.text)
        : writeClipboardSync(b.text),
    };
  },
  async pastetext(ctx) {
    const text = ctx.clipboard.readText
      ? ctx.clipboard.readText()
      : readClipboardTextSync();
    return { ok: text !== null, text: text ?? "" };
  },
};

// Eager lightweight operations kept resident at server boot.
Object.assign(
  operations,
  aboutOperations,
  themeOperations,
  checkOperations,
  openWithOperations,
  infoOperations,
  editorOperations,
  permsOperations,
  clipboardOperations,
  qrOperations,
  planOperations,
  compareOperations,
  workspaceOperations,
  actionOperations,
  windowOperations,
  hostedStudioOperations,
  cliUtilsOperations,
  folderWatchOperations,
  paneGitOperations,
);

// Heavy cold subsystems are mapped synchronously here for API_OPERATIONS parity
// and loaded lazily on first invocation via fmLazyOps.ts.
Object.assign(operations, LAZY_OPERATIONS);

/** List of all registered File Manager JSON API operation names. */
export const API_OPERATIONS = Object.keys(operations);

function json(status: number, data: unknown): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: secureHeaders({ "Content-Type": MIME.json! }),
  });
}

function failure(err: unknown): Response {
  if (err instanceof FmError) {
    const needsConfirm =
      err.code === "NEEDS_CONFIRM" || err.code === "TYPE_MISMATCH";
    return json(needsConfirm ? 409 : 400, {
      ok: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
    });
  }
  const info = describeFsError(err);
  const unexpected = info.code === "UNKNOWN" || !/^E[A-Z]+$/.test(info.code);
  return json(unexpected ? 500 : 400, { ok: false, error: info });
}

interface CachedStaticAsset {
  mtimeMs: number;
  size: number;
  etag: string;
  raw: Uint8Array<ArrayBuffer>;
  gzip: Uint8Array<ArrayBuffer> | null;
}

const MAX_STATIC_ASSET_CACHE = 400;

function acceptsGzipEncoding(header: string | null): boolean {
  if (!header) return false;
  for (const rawPart of header.split(",")) {
    const [name = "", ...params] = rawPart.trim().split(";");
    const lower = name.trim().toLowerCase();
    if (lower !== "gzip" && lower !== "*") continue;
    const qParam = params
      .map((p) => p.trim())
      .find((p) => p.toLowerCase().startsWith("q="));
    if (qParam && Number(qParam.slice(2)) === 0) continue;
    if (lower === "gzip") return true;
  }
  return false;
}

function ifNoneMatchMatches(header: string | null, etag: string): boolean {
  if (!header) return false;
  const trimmed = header.trim();
  if (trimmed === "*") return true;
  const normalize = (tag: string) => tag.trim().replace(/^W\//i, "");
  const target = normalize(etag);
  return trimmed
    .split(",")
    .some((candidate) => normalize(candidate) === target);
}

/** Starts the File Manager local HTTP and WebSocket server on `127.0.0.1` and returns the running server handle. */
export function startFileManagerServer(options: FileManagerServerOptions = {}) {
  const ctx = createContext({
    ...options.context,
    requireServeLanConfirm: options.context?.requireServeLanConfirm ?? true,
  });
  const token = options.token ?? randomBytes(24).toString("base64url");
  const assets = getFileManagerAssetsDir();

  const terminals = createTerminalHub(undefined, assets);
  const folderWatch = createWatchHub(ctx);
  const terminalCwdPollMs = Math.max(
    50,
    options?.cwdPollMs ?? (Number(process.env.FM_TERMINAL_CWD_POLL_MS) || 1000),
  );
  const primaryHostname = (options.host ?? "127.0.0.1").toLowerCase();
  const startEncoded = options.startPath
    ? encodeURIComponent(nodePath.resolve(options.startPath))
    : "";
  let cachedIndexMtime = -1;
  let cachedIndexTemplate = "";
  const staticAssetCache = new Map<string, CachedStaticAsset>();

  async function serveStaticAsset(
    req: Request,
    file: string,
    contentType: string,
    compressible: boolean,
  ): Promise<Response> {
    const st = await fsp.stat(file).catch(() => null);
    if (!st?.isFile()) {
      return new Response("Not Found", {
        status: 404,
        headers: secureHeaders(),
      });
    }
    let entry = staticAssetCache.get(file);
    if (!entry || entry.mtimeMs !== st.mtimeMs || entry.size !== st.size) {
      const buf = await fsp.readFile(file);
      const raw = new Uint8Array(buf.byteLength);
      raw.set(buf);
      const etag = `"${createHash("sha256").update(raw).digest("hex").slice(0, 24)}"`;
      const gzip =
        compressible && raw.byteLength >= 256
          ? new Uint8Array(Bun.gzipSync(raw))
          : null;
      entry = { mtimeMs: st.mtimeMs, size: st.size, etag, raw, gzip };
      if (staticAssetCache.size >= MAX_STATIC_ASSET_CACHE) {
        const oldest = staticAssetCache.keys().next().value;
        if (oldest !== undefined) staticAssetCache.delete(oldest);
      }
      staticAssetCache.set(file, entry);
    } else {
      staticAssetCache.delete(file);
      staticAssetCache.set(file, entry);
    }

    const baseHeaders: Record<string, string> = {
      "Content-Security-Policy": CSP,
      "Cache-Control": "private, no-cache",
      ETag: entry.etag,
      Vary: "Accept-Encoding",
    };

    if (ifNoneMatchMatches(req.headers.get("if-none-match"), entry.etag)) {
      return new Response(null, {
        status: 304,
        headers: secureHeaders(baseHeaders),
      });
    }

    const useGzip =
      entry.gzip !== null &&
      acceptsGzipEncoding(req.headers.get("accept-encoding"));
    const headers = secureHeaders({
      ...baseHeaders,
      "Content-Type": contentType,
      ...(useGzip ? { "Content-Encoding": "gzip" } : {}),
    });
    if (req.method === "HEAD") {
      return new Response(null, { status: 200, headers });
    }
    return new Response(useGzip ? entry.gzip! : entry.raw, { headers });
  }

  async function serveEmbedded(
    id: string,
    rel: string,
    host: string,
    query: URLSearchParams,
  ): Promise<Response> {
    const notFound = () =>
      new Response("Not Found", { status: 404, headers: secureHeaders() });
    const app = Object.prototype.hasOwnProperty.call(EMBEDDED_APPS, id)
      ? EMBEDDED_APPS[id]!
      : undefined;
    if (!app) return notFound();
    const dir = nodePath.join(assets, "..", app.dir);
    let name: string;
    try {
      name = decodeURIComponent(rel);
    } catch {
      return notFound();
    }
    if (name === "" || name.endsWith("/")) name += "index.html";
    if (
      !/^[\w.\-]+(\/[\w.\-]+)*$/.test(name) ||
      name.split("/").some((part) => part === "." || part === "..")
    )
      return notFound();
    const ext = /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase() ?? "";
    const type = EMBED_TYPES[ext];
    const file = nodePath.join(dir, name);
    if (!type || !file.startsWith(dir + nodePath.sep)) return notFound();
    const st = await fsp.stat(file).catch(() => null);
    if (!st?.isFile()) return notFound();
    const [realDir, realFile] = await Promise.all([
      fsp.realpath(dir).catch(() => ""),
      fsp.realpath(file).catch(() => ""),
    ]);
    if (!realDir || !realFile || !realFile.startsWith(realDir + nodePath.sep))
      return notFound();
    const headers = secureHeaders({
      "Content-Type": type,
      "Content-Security-Policy": embeddedCsp(app, host),
    });
    if (name === "index.html") {
      // The timer asks its page address for its music playlist (a list of tracks kept in a file next to it).
      if (id === "timer" && query.get("action") === "sync_codecaine_playlist") {
        let tracks: unknown[] = [];
        try {
          const parsed = JSON.parse(
            await fsp.readFile(
              nodePath.join(dir, "cache", "codecaine_playlist.json"),
              "utf8",
            ),
          );
          if (Array.isArray(parsed)) tracks = parsed;
        } catch {
          // no playlist file: an empty list
        }
        return json(200, { success: true, count: tracks.length, tracks });
      }
      let html = await fsp.readFile(realFile, "utf8");
      const headOpen = /<head[^>]*>/i.exec(html);
      if (headOpen) {
        const idx = headOpen.index + headOpen[0].length;
        html = html.slice(0, idx) + LINK_BRIDGE + html.slice(idx);
      } else {
        html = LINK_BRIDGE + html;
      }
      const at = html.lastIndexOf("</head>");
      const styleTweak = `<style>${app.hideCss}</style>`;
      let finalHtml =
        at >= 0
          ? html.slice(0, at) + styleTweak + html.slice(at)
          : html + styleTweak;
      finalHtml = injectGameMasterFx(finalHtml);
      return new Response(finalHtml, { headers });
    }
    return new Response(Bun.file(realFile), { headers });
  }

  const server = Bun.serve<
    TerminalSocketData | HostedSocketData | WatchSocketData
  >({
    port: options.port ?? 0,
    hostname: options.host ?? "127.0.0.1",
    maxRequestBodySize: 32 * 1024 * 1024,
    idleTimeout: 255,
    websocket: {
      open(ws) {
        if ("kind" in ws.data) {
          if (ws.data.kind === "watch") {
            ws.data.client = folderWatch.attach({
              send: (text) => void ws.send(text),
              close: (code, reason) => {
                try {
                  ws.close(code, reason);
                } catch {}
              },
            });
            return;
          }
          ws.data.peer = { send: (text) => void ws.send(text) };
          ws.data.session.attach(ws.data.peer);
          return;
        }
        const { cwd, cols, rows } = ws.data;
        const send = (message: object) => {
          try {
            ws.send(JSON.stringify(message));
          } catch {}
        };
        try {
          const session = terminals.open(ctx, {
            cwd,
            cols,
            rows,
            cwdPollMs: terminalCwdPollMs,
            onData: (data) => send({ type: "output", data }),
            onExit: (code) => {
              send({ type: "exit", code });
              try {
                ws.close(1000, "The shell ended.");
              } catch {}
            },
          });
          if (!session) {
            send({
              type: "error",
              message: "Too many terminals are open. Close one first.",
            });
            return void ws.close(1008, "Too many terminals.");
          }
          ws.data.session = session;
          // Tell the page whenever the shell changes folder, so the file list can follow it.
          // The shell reports real paths, so compare with the real path of where it started (a symlinked folder would otherwise look like a move).
          let last = ws.data.cwd;
          try {
            last =
              ctx.platform === "win32"
                ? realpathSync.native(ws.data.cwd)
                : realpathSync(ws.data.cwd);
          } catch {}
          let busy = false;
          let alive = true;
          let lastShell = session.shell;
          let lastWsl = JSON.stringify(session.wsl ?? null);
          const check = async () => {
            if (busy || !alive) return;
            busy = true;
            try {
              const now =
                session.cwd ?? (await shellFolder(ctx.platform, session.pid));
              const wsl = JSON.stringify(session.wsl ?? null);
              if (
                alive &&
                now &&
                (now !== last || session.shell !== lastShell || wsl !== lastWsl)
              ) {
                last = now;
                lastShell = session.shell;
                lastWsl = wsl;
                send({
                  type: "cwd",
                  path: now,
                  shell: lastShell,
                  ...(session.wsl ? { wsl: session.wsl } : {}),
                });
              }
            } finally {
              busy = false;
            }
          };
          const timer = setInterval(() => void check(), terminalCwdPollMs);
          timer.unref?.();
          ws.data.watch = {
            check: () => void check(),
            stop: () => {
              alive = false;
              clearInterval(timer);
            },
          };
        } catch (err) {
          send({
            type: "error",
            message: `The terminal couldn't start: ${describeFsError(err).message}`,
          });
          ws.close(1011, "Could not start.");
        }
      },
      message(ws, message) {
        if ("kind" in ws.data) {
          if (ws.data.kind === "watch") {
            if (typeof message === "string" && ws.data.client) {
              void folderWatch.handleMessage(ws.data.client, message);
            }
            return;
          }
          if (typeof message === "string" && ws.data.peer)
            void ws.data.session.handleMessage(ws.data.peer, message);
          return;
        }
        if (typeof message !== "string" || message.length > MAX_INPUT_BYTES)
          return;
        let m: any;
        try {
          m = JSON.parse(message);
        } catch {
          return;
        }
        if (!m || typeof m !== "object") return;
        const term = ws.data as TerminalSocketData;
        if (m.type === "input" && typeof m.data === "string") {
          term.session?.write(m.data);
          // A command was run: look soon, and again once it has had time to change folder.
          if (/[\r\n]/.test(m.data))
            for (const ms of [120, 450, 1200])
              setTimeout(() => term.watch?.check(), ms).unref?.();
        } else if (m.type === "resize")
          term.session?.resize(
            clampSize(m.cols, 80, 2, 500),
            clampSize(m.rows, 24, 1, 200),
          );
      },
      close(ws) {
        if ("kind" in ws.data) {
          if (ws.data.kind === "watch") {
            if (ws.data.client) folderWatch.detach(ws.data.client);
            return;
          }
          if (ws.data.peer) ws.data.session.detach(ws.data.peer);
          return;
        }
        const term = ws.data as TerminalSocketData;
        term.watch?.stop();
        term.session?.close();
      },
    },
    async fetch(req, srv) {
      try {
        srv.timeout(req, 0);
      } catch {}
      const blocked = guardLocalRequest(req);
      if (blocked) return blocked;
      const url = new URL(req.url);
      const path = url.pathname;

      try {
        // Embedded apps are served to an iframe on the other loopback spelling, which is a separate origin.
        const embedded = /^\/app\/([a-z0-9_]+)\/(.*)$/.exec(path);
        if (embedded) {
          if (req.method !== "GET")
            return new Response("Method Not Allowed", {
              status: 405,
              headers: secureHeaders(),
            });
          if (url.hostname.toLowerCase() === primaryHostname)
            return new Response("Not Found", {
              status: 404,
              headers: secureHeaders(),
            });
          if (embedded[1] === "hosted" || embedded[1] === "hostedws") {
            // A tool's frame and its socket: only on the other loopback spelling, and only with that tool's secret.
            const id = embedded[2]!.replace(/\/$/, "");
            const secret = url.searchParams.get("s");
            if (embedded[1] === "hosted")
              return hostedPageResponse(
                ctx,
                id,
                secret,
                url.host,
                alternateOrigin(url.host),
                secureHeaders,
              );
            if (req.headers.get("origin") !== `http://${url.host}`)
              return new Response("Forbidden", {
                status: 403,
                headers: secureHeaders(),
              });
            const session = hostedSessionFor(ctx, id, secret);
            if (!session)
              return new Response("Not Found", {
                status: 404,
                headers: secureHeaders(),
              });
            if (
              srv.upgrade(req, {
                data: { kind: "hosted", session } satisfies HostedSocketData,
              })
            )
              return undefined;
            return new Response("This address only accepts a WebSocket.", {
              status: 426,
              headers: secureHeaders(),
            });
          }
          if (embedded[1] === "dbstudio") {
            // Only on the other loopback spelling, like the other embedded apps: the File Manager's own origin never serves a studio frame.
            const [{ studioFrameResponse }, { dbState }] = await Promise.all([
              loadDbFrameModule(),
              loadDbStateModule(),
            ]);
            return studioFrameResponse(
              dbState(ctx).studios,
              embedded[2]!.replace(/\/$/, ""),
              alternateOrigin(url.host),
              secureHeaders,
            );
          }
          return await serveEmbedded(
            embedded[1]!,
            embedded[2]!,
            url.host,
            url.searchParams,
          );
        }
        // Anything else is only for this window's own address, so a page on the calculator's origin can't reach the token.
        if (url.hostname.toLowerCase() !== primaryHostname)
          return new Response("Not Found", {
            status: 404,
            headers: secureHeaders(),
          });
        if (
          (req.method === "GET" || req.method === "HEAD") &&
          (path === "/" || path === "/index.html")
        ) {
          const file = nodePath.join(assets, "index.html");
          const st = await fsp.stat(file).catch(() => null);
          if (!st?.isFile())
            return new Response("The File Manager page is missing.", {
              status: 500,
            });
          if (req.method === "HEAD") {
            return new Response(null, {
              status: 200,
              headers: secureHeaders({ "Content-Type": MIME.html! }),
            });
          }
          if (st.mtimeMs !== cachedIndexMtime || !cachedIndexTemplate) {
            const rawHtml = await fsp.readFile(file, "utf8");
            cachedIndexTemplate = rawHtml
              .replaceAll("__FM_TOKEN__", token)
              .replaceAll("__FM_PLATFORM__", ctx.platform)
              .replaceAll("__FM_ARCH__", process.arch)
              .replaceAll(
                "__FM_PHONON__",
                ctx.platform === "darwin" ||
                  ctx.platform === "linux" ||
                  ctx.platform === "win32"
                  ? "1"
                  : "0",
              )
              .replaceAll("__FM_START__", startEncoded);
            cachedIndexMtime = st.mtimeMs;
          }
          const nonce = randomBytes(16).toString("base64");
          const html = cachedIndexTemplate.replaceAll("__FM_NONCE__", nonce);
          return new Response(html, {
            headers: secureHeaders({
              "Content-Type": MIME.html!,
              "Content-Security-Policy": pageCsp(url.host, nonce),
              "Cache-Control": "no-store, no-cache, must-revalidate",
              Pragma: "no-cache",
              Expires: "0",
            }),
          });
        }

        // Live folder watch WebSocket: same token + loopback origin checks as /api/terminal.
        if (req.method === "GET" && path === "/ws/watch") {
          if (!tokenMatches(url.searchParams.get("token"), token))
            return json(401, {
              ok: false,
              error: {
                code: "NO_TOKEN",
                message: "Not allowed. Reload the File Manager window.",
              },
            });
          if (req.headers.get("origin") !== `http://${url.host}`)
            return json(403, {
              ok: false,
              error: { code: "BAD_ORIGIN", message: "Not allowed." },
            });
          if (
            srv.upgrade(req, {
              data: { kind: "watch" } satisfies WatchSocketData,
            })
          )
            return undefined;
          return new Response("This address only accepts a WebSocket.", {
            status: 426,
            headers: secureHeaders(),
          });
        }

        // The terminal: a WebSocket that needs the session token and must come from this page's own address.
        if (req.method === "GET" && path === "/api/terminal") {
          if (!tokenMatches(url.searchParams.get("token"), token))
            return json(401, {
              ok: false,
              error: {
                code: "NO_TOKEN",
                message: "Not allowed. Reload the File Manager window.",
              },
            });
          if (!terminalSupported(ctx.platform))
            return json(501, {
              ok: false,
              error: {
                code: "NO_TERMINAL",
                message: "The terminal isn't available on this system yet.",
              },
            });
          if (req.headers.get("origin") !== `http://${url.host}`)
            return json(403, {
              ok: false,
              error: { code: "BAD_ORIGIN", message: "Not allowed." },
            });
          const cwd = absolutePath(ctx, url.searchParams.get("path"));
          if (!(await fsp.stat(cwd)).isDirectory())
            return json(400, {
              ok: false,
              error: { code: "NOT_A_FOLDER", message: "That isn't a folder." },
            });
          const data: TerminalSocketData = {
            cwd,
            cols: clampSize(url.searchParams.get("cols"), 80, 2, 500),
            rows: clampSize(url.searchParams.get("rows"), 24, 1, 200),
          };
          if (srv.upgrade(req, { data })) return undefined;
          return new Response("This address only accepts a WebSocket.", {
            status: 426,
            headers: secureHeaders(),
          });
        }

        const vendor =
          /^\/vendor\/(xterm\.mjs|addon-fit\.mjs|xterm\.css|LICENSE-xterm\.txt)$/.exec(
            path,
          );
        if ((req.method === "GET" || req.method === "HEAD") && vendor) {
          const file = nodePath.join(assets, "vendor", vendor[1]!);
          const type = vendor[1]!.endsWith(".css")
            ? MIME.css!
            : vendor[1]!.endsWith(".txt")
              ? "text/plain; charset=utf-8"
              : MIME.js!;
          return await serveStaticAsset(req, file, type, true);
        }

        const ui = /^\/ui\/([\w.-]+\.(js|css|svg|png))$/.exec(path);
        if ((req.method === "GET" || req.method === "HEAD") && ui) {
          const file = nodePath.join(assets, "ui", ui[1]!);
          const ext = ui[2]!;
          return await serveStaticAsset(req, file, MIME[ext]!, ext !== "png");
        }

        if (req.method === "GET" && path === "/api/health") {
          return json(200, {
            status: "ok",
            app: APP_ID,
            name: APP_NAME,
            version: APP_VERSION,
            platform: ctx.platform,
            timestamp: Date.now(),
          });
        }

        if (req.method === "GET" && path === "/api/phonon/audio") {
          if (!tokenMatches(url.searchParams.get("token"), token))
            return json(401, {
              ok: false,
              error: { code: "NO_TOKEN", message: "Not allowed." },
            });
          const audioId = url.searchParams.get("id") ?? "";
          const { getCachedAudioFile } = await loadPhononModule();
          const wavFile = getCachedAudioFile(ctx, audioId);
          if (!wavFile)
            return json(404, {
              ok: false,
              error: {
                code: "NOT_FOUND",
                message: "Audio chunk expired or not found.",
              },
            });
          const st = await fsp.stat(wavFile).catch(() => null);
          if (!st?.isFile())
            return json(404, {
              ok: false,
              error: { code: "NOT_FOUND", message: "Audio chunk not found." },
            });
          return fileResponse(
            req,
            wavFile,
            st.size,
            secureHeaders({
              "Content-Type": "audio/wav",
              "Cache-Control": "private, max-age=600",
            }),
          );
        }

        if (req.method === "GET" && path === "/api/ollama/audio") {
          if (!tokenMatches(url.searchParams.get("token"), token))
            return json(401, {
              ok: false,
              error: { code: "NO_TOKEN", message: "Not allowed." },
            });
          const audioId = url.searchParams.get("id") ?? "";
          const { getCachedOllamaAudioFile } = await loadOllamaModule();
          const cached = getCachedOllamaAudioFile(audioId);
          if (!cached)
            return json(404, {
              ok: false,
              error: {
                code: "NOT_FOUND",
                message: "Speech audio expired or not found.",
              },
            });
          const st = await fsp.stat(cached.absPath).catch(() => null);
          if (!st?.isFile())
            return json(404, {
              ok: false,
              error: {
                code: "NOT_FOUND",
                message: "Speech audio file not found.",
              },
            });
          return fileResponse(
            req,
            cached.absPath,
            st.size,
            secureHeaders({
              "Content-Type": cached.mime,
              "Cache-Control": "private, max-age=600",
            }),
          );
        }

        if (req.method === "POST" && path === "/api/ollama/stream") {
          if (!tokenMatches(req.headers.get("x-fm-token"), token))
            return json(401, {
              ok: false,
              error: {
                code: "NO_TOKEN",
                message: "Not allowed. Reload the File Manager window.",
              },
            });
          const { handleOllamaStreamRequest } = await loadOllamaModule();
          return await handleOllamaStreamRequest(ctx, req);
        }

        if (req.method === "GET" && path === "/api/bionic/audio") {
          if (!tokenMatches(url.searchParams.get("token"), token))
            return json(401, {
              ok: false,
              error: { code: "NO_TOKEN", message: "Not allowed." },
            });
          const audioId = url.searchParams.get("id") ?? "";
          const [{ getCachedBionicAudioFile }, ollamaMod] = await Promise.all([
            loadBionicModule(),
            Promise.resolve(getLoadedOllamaModule()),
          ]);
          const cached =
            getCachedBionicAudioFile(audioId, ctx) ??
            ollamaMod?.getCachedOllamaAudioFile(audioId) ??
            null;
          if (!cached)
            return json(404, {
              ok: false,
              error: {
                code: "NOT_FOUND",
                message: "Bionic speech audio expired or not found.",
              },
            });
          const st = await fsp.stat(cached.absPath).catch(() => null);
          if (!st?.isFile())
            return json(404, {
              ok: false,
              error: {
                code: "NOT_FOUND",
                message: "Bionic speech audio file not found.",
              },
            });
          return fileResponse(
            req,
            cached.absPath,
            st.size,
            secureHeaders({
              "Content-Type": cached.mime,
              "Cache-Control": "private, max-age=600",
            }),
          );
        }

        if (req.method === "POST" && path === "/api/bionic/stream") {
          if (!tokenMatches(req.headers.get("x-fm-token"), token))
            return json(401, {
              ok: false,
              error: {
                code: "NO_TOKEN",
                message: "Not allowed. Reload the File Manager window.",
              },
            });
          const { handleBionicStreamRequest } = await loadBionicModule();
          return await handleBionicStreamRequest(ctx, req);
        }

        if (req.method === "GET" && path === "/api/raw") {
          if (!tokenMatches(url.searchParams.get("token"), token))
            return json(401, {
              ok: false,
              error: { code: "NO_TOKEN", message: "Not allowed." },
            });
          const file = absolutePath(ctx, url.searchParams.get("path"));
          const name = pathApi(ctx).basename(file);
          const ext = extensionOf(name);
          const preview = {
            "Content-Security-Policy": "sandbox; default-src 'none'",
            "Cache-Control": "private, max-age=30",
          };
          const thumb = url.searchParams.get("thumb") === "1";
          const forceConvert = url.searchParams.get("convert") === "1";
          const fontMime =
            url.searchParams.get("font") === "1" ? FONT_MIME[ext] : undefined;
          const media = MEDIA_MIME[ext];
          const isImage = classify(name, false).preview === "image";
          const picture =
            !forceConvert && RAW_MIME[ext] && isImage
              ? RAW_MIME[ext]
              : undefined;
          const convertImg = isImage && (!picture || forceConvert);
          // Subtitle files next to a video (the player turns .srt into WebVTT itself).
          const subtitle =
            ext === "vtt" || ext === "srt"
              ? "text/plain; charset=utf-8"
              : undefined;
          const lyrics =
            url.searchParams.get("lyrics") === "1" &&
            (ext === "lrc" || ext === "txt");
          // Only what a preview can show is served, and that is decided by the name before the disk is touched.
          if (
            !thumb &&
            !media &&
            !picture &&
            !convertImg &&
            !subtitle &&
            !lyrics &&
            !fontMime
          )
            return json(415, {
              ok: false,
              error: {
                code: "CANT_PREVIEW",
                message: "That kind of file can't be previewed this way.",
              },
            });
          const st = await fsp.stat(file);
          const allowPkgThumb =
            thumb &&
            st.isDirectory() &&
            isDocumentPackageName(pathApi(ctx).basename(file));
          if (!st.isFile() && !allowPkgThumb)
            return json(400, {
              ok: false,
              error: { code: "NOT_A_FILE", message: "That isn't a file." },
            });
          const real = await fsp.realpath(file).catch(() => file);
          const realTrash = await fsp
            .realpath(ctx.trashRoot)
            .catch(() => ctx.trashRoot);
          if (isSameOrInside(real, realTrash, ctx.platform)) {
            return json(403, {
              ok: false,
              error: {
                code: "PROTECTED",
                message: "Items in the Recycle Bin cannot be read directly.",
              },
            });
          }
          if (fontMime) {
            if (st.size > 32 * 1024 * 1024)
              return json(413, {
                ok: false,
                error: {
                  code: "TOO_BIG",
                  message: "That font file is too big to preview.",
                },
              });
            return new Response(Bun.file(real), {
              headers: secureHeaders({ "Content-Type": fontMime, ...preview }),
            });
          }
          if (lyrics) {
            if (st.size > 256 * 1024)
              return json(413, {
                ok: false,
                error: {
                  code: "TOO_BIG",
                  message: "That lyrics file exceeds the 256 KB display limit.",
                },
              });
            return new Response(Bun.file(real), {
              headers: secureHeaders({
                "Content-Type": "text/plain; charset=utf-8",
                ...preview,
              }),
            });
          }
          // A picture of a document that only the system's Quick Look can draw (macOS), or a disk-cached video poster frame.
          if (thumb) {
            const png =
              (isVideoThumbName(name)
                ? await videoThumbnailFor(ctx, file)
                : null) ??
              (await thumbnailFor(ctx, file)) ??
              (isImage ? await imagePreviewFor(ctx, file) : null);
            if (!png)
              return json(404, {
                ok: false,
                error: {
                  code: "NO_THUMBNAIL",
                  message: "This computer can't draw a preview of that file.",
                },
              });
            return new Response(Bun.file(png), {
              headers: secureHeaders({
                "Content-Type": "image/png",
                ...preview,
              }),
            });
          }
          // Sound and video: streamed in pieces, so playing starts at once and seeking works.
          if (media)
            return fileResponse(
              req,
              real,
              st.size,
              secureHeaders({
                "Content-Type": media,
                ...preview,
                "Cache-Control": "private, max-age=3600",
              }),
            );
          if (subtitle) {
            if (st.size > 2 * 1024 * 1024)
              return json(413, {
                ok: false,
                error: {
                  code: "TOO_BIG",
                  message: "That subtitle file is too big.",
                },
              });
            return new Response(Bun.file(real), {
              headers: secureHeaders({ "Content-Type": subtitle, ...preview }),
            });
          }
          if (st.size > MAX_RAW_BYTES)
            return json(413, {
              ok: false,
              error: {
                code: "TOO_BIG",
                message: "That picture is too big to preview.",
              },
            });
          if (convertImg) {
            const png = await imagePreviewFor(ctx, file);
            if (!png)
              return json(404, {
                ok: false,
                error: {
                  code: "NO_THUMBNAIL",
                  message:
                    "This computer can't draw a preview of that picture.",
                },
              });
            return new Response(Bun.file(png), {
              headers: secureHeaders({
                "Content-Type": "image/png",
                ...preview,
              }),
            });
          }
          if (ext === "svgz") {
            try {
              const rawBytes = await fsp.readFile(real);
              const svgBytes = await new Promise<Buffer>((resolve, reject) => {
                gunzip(
                  rawBytes,
                  { maxOutputLength: 16 * 1024 * 1024 },
                  (err, out) => (err ? reject(err) : resolve(out)),
                );
              });
              return new Response(new Uint8Array(svgBytes), {
                headers: secureHeaders({
                  "Content-Type": "image/svg+xml",
                  ...preview,
                }),
              });
            } catch {
              return json(415, {
                ok: false,
                error: {
                  code: "BAD_ARCHIVE",
                  message: "That compressed SVG image couldn't be unpacked.",
                },
              });
            }
          }
          return new Response(Bun.file(real), {
            headers: secureHeaders({ "Content-Type": picture!, ...preview }),
          });
        }

        if (req.method === "POST" && path === "/api/upload-drop") {
          if (!tokenMatches(req.headers.get("x-fm-token"), token))
            return json(401, {
              ok: false,
              error: {
                code: "NO_TOKEN",
                message: "Not allowed. Reload the File Manager window.",
              },
            });
          const declared = Number(req.headers.get("content-length") ?? 0);
          if (declared > MAX_UPLOAD_DROP_BYTES)
            return json(413, {
              ok: false,
              error: {
                code: "TOO_LARGE",
                message: "That dropped file is too large (32 MB limit).",
              },
            });
          const contentType = (
            req.headers.get("content-type") ?? ""
          ).toLowerCase();
          let rawDir: unknown =
            url.searchParams.get("dir") ?? req.headers.get("x-fm-dir");
          let rawName: unknown =
            url.searchParams.get("name") ?? req.headers.get("x-fm-name");
          let bytes: Uint8Array;
          if (contentType.includes("multipart/form-data")) {
            let form: FormData;
            try {
              form = await req.formData();
            } catch {
              return json(400, {
                ok: false,
                error: {
                  code: "BAD_REQUEST",
                  message: "Could not read the uploaded file data.",
                },
              });
            }
            const dirField = form.get("dir");
            if (typeof dirField === "string" && dirField) rawDir = dirField;
            const nameField = form.get("name");
            const fileField = form.get("file");
            if (!(fileField instanceof Blob)) {
              return json(400, {
                ok: false,
                error: {
                  code: "BAD_REQUEST",
                  message: "No file data was provided.",
                },
              });
            }
            if (typeof nameField === "string" && nameField) {
              rawName = nameField;
            } else if (
              "name" in fileField &&
              typeof fileField.name === "string" &&
              fileField.name
            ) {
              rawName = fileField.name;
            }
            bytes = new Uint8Array(await fileField.arrayBuffer());
          } else {
            bytes = new Uint8Array(await req.arrayBuffer());
          }
          if (bytes.byteLength > MAX_UPLOAD_DROP_BYTES)
            return json(413, {
              ok: false,
              error: {
                code: "TOO_LARGE",
                message: "That dropped file is too large (32 MB limit).",
              },
            });
          const dir = absolutePath(ctx, rawDir);
          await assertFolder(dir, "The destination folder");
          assertCreatable(ctx, dir);
          const base =
            typeof rawName === "string"
              ? nodePath.posix.basename(rawName.replace(/\\/g, "/"))
              : "";
          const cleaned = cleanName(base);
          const nameReason = validateName(cleaned, ctx.platform);
          if (nameReason) throw new FmError("BAD_NAME", nameReason);
          const taken = new Set(await fsp.readdir(dir));
          const finalName = uniqueName(cleaned, (n) => taken.has(n));
          const p = pathApi(ctx);
          const destPath = p.join(dir, finalName);
          const tmpPath = p.join(
            dir,
            `.fm-drop-${randomBytes(6).toString("hex")}.tmp`,
          );
          try {
            await fsp.writeFile(tmpPath, bytes, { flag: "wx" });
            await fsp.rename(tmpPath, destPath);
          } catch (err) {
            await fsp.unlink(tmpPath).catch(() => {});
            throw err;
          }
          return json(200, {
            ok: true,
            path: destPath,
            name: finalName,
            size: bytes.byteLength,
          });
        }

        if (req.method === "POST" && path.startsWith("/api/")) {
          if (!tokenMatches(req.headers.get("x-fm-token"), token))
            return json(401, {
              ok: false,
              error: {
                code: "NO_TOKEN",
                message: "Not allowed. Reload the File Manager window.",
              },
            });
          const op = path.slice("/api/".length);
          const handler = Object.prototype.hasOwnProperty.call(operations, op)
            ? operations[op]
            : undefined;
          if (!handler)
            return json(404, {
              ok: false,
              error: {
                code: "UNKNOWN_OPERATION",
                message: "Unknown operation.",
              },
            });
          if (
            !(req.headers.get("content-type") ?? "")
              .toLowerCase()
              .startsWith("application/json")
          )
            return json(415, {
              ok: false,
              error: { code: "NOT_JSON", message: "Requests must be JSON." },
            });
          const maxBodyBytes =
            op === "transcribe/mic" ||
            op.startsWith("phonon/") ||
            op.startsWith("kindle/")
              ? 24 * 1024 * 1024
              : op.startsWith("ollama/") ||
                  op.startsWith("bionic/") ||
                  op.startsWith("transcribe/")
                ? 8 * 1024 * 1024
                : MAX_BODY_BYTES;
          const declared = Number(req.headers.get("content-length") ?? 0);
          if (declared > maxBodyBytes)
            return json(413, {
              ok: false,
              error: {
                code: "TOO_LARGE",
                message: "That request is too large.",
              },
            });
          const text = await req.text();
          if (text.length > maxBodyBytes)
            return json(413, {
              ok: false,
              error: {
                code: "TOO_LARGE",
                message: "That request is too large.",
              },
            });
          let body: Record<string, any>;
          try {
            body = text ? JSON.parse(text) : {};
          } catch {
            return json(400, {
              ok: false,
              error: {
                code: "BAD_JSON",
                message: "That request wasn't valid JSON.",
              },
            });
          }
          if (!body || typeof body !== "object" || Array.isArray(body))
            return json(400, {
              ok: false,
              error: {
                code: "BAD_JSON",
                message: "That request must be a JSON object.",
              },
            });
          const data = await handler(ctx, body);
          return json(200, { ok: true, ...(data as object) });
        }

        return new Response("Not Found", {
          status: 404,
          headers: secureHeaders(),
        });
      } catch (err) {
        return failure(err);
      }
    },
  });

  // Stopping the server must also end every shell it started and run session-aware cleanup only for loaded engines.
  const stopServer = server.stop.bind(server);
  server.stop = (closeActiveConnections?: boolean) => {
    folderWatch.closeAll();
    terminals.closeAll();
    ctx.jobs.cancelAll();
    const ollamaMod = getLoadedOllamaModule();
    if (ollamaMod) {
      void ollamaMod.shutdownOllamaForFileManager(ctx, { timeoutMs: 1800 });
    }
    const bionicMod = getLoadedBionicModule();
    if (bionicMod) {
      void bionicMod.shutdownBionicForFileManager(ctx);
    }
    for (const dispose of ctx.disposers.splice(0)) {
      try {
        dispose();
      } catch {}
    }
    return stopServer(closeActiveConnections);
  };

  return Object.assign(server, { token, context: ctx });
}
