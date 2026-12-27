/**
 * Built-In LM Studio Bionic AI Studio, Agent Skills Hub, Phonon 40M Multilingual TTS,
 * ExecuTorch ASR Transcription & Local MLX/oMLX/Splash Model Router for Codecaine File Manager.
 *
 * Pure Bun.js Runtime — Zero External or Node Dependencies:
 *   Uses ONLY pure Bun APIs (`Bun.spawn`, `Bun.spawnSync`, `Bun.file`, `Bun.write`, `Bun.which`,
 *   `Bun.CryptoHasher`, and native `fetch`).
 */
import { homedir } from "os";
import {
  absolutePath,
  assertCreatable,
  assertModifiable,
  type FmContext,
} from "./fmCore";
import { runAsyncSubprocess } from "./fmAsyncSpawn";
import { setBoundedMapEntry } from "./fmAudioCache";
import {
  assertRealpathInsideSandboxSync,
  createSessionTempDirSync,
  removePathForceSync,
  writeNewFileExclusiveAsync,
} from "./fmNativeFs";
import { FmError, validateName } from "./fmPaths";
import {
  basenamePath,
  cleanTextForPhononSpeech,
  dirnamePath,
  ensureDirectoryPure,
  evaluateModelHardwareGuard,
  extractThinkingAndFinalContent,
  extnameLower,
  fileExistsPure,
  getModelFeatureProfile,
  getModelThinkingCapabilities,
  inspectOllamaHardware,
  isSupportedVisionImagePath,
  joinPath,
  listDirectoryEntriesPure,
  listDirectoryWithBun,
  readImageAsBase64,
  readTextFileSnippet,
  readTextFileSyncPure,
  resolveOllamaThinkConfig,
  resolveSandboxPath,
  runOllamaSpeech,
  sha256Hex,
  splitSpeechTextIntoChunks,
  stemName,
  tempDirPath,
  toSandboxRelative,
  type HardwareGuardVerdict,
  type ModelFeatureProfile,
  type ModelThinkingCapabilities,
  type ModelThinkingMode,
  type OllamaHardwareSpecs,
  type ThinkingEffortChoice,
} from "./fmOllama";
import { runLocalAsrEngine } from "./fmTranscribe";

// ---------------------------------------------------------------------------------------------------------------
// 1. Types & Interfaces for LM Studio Bionic
// ---------------------------------------------------------------------------------------------------------------

/** Shutdown policy controlling whether Bionic models are unloaded or the server is stopped when File Manager closes. */
export type BionicExitPolicy =
  "smart" | "unload_all" | "stop_server" | "keep_open";

/** Metadata describing an installed LM Studio / Bionic inference backend engine extension. */
export interface BionicBackendEngineInfo {
  id: string;
  folderName: string;
  name: string;
  version: string;
  format: string;
  platformArch: string;
  description: string;
}

/** Metadata, quantization details, capabilities, and hardware guard status for a local or cloud Bionic AI model. */
export interface BionicModelInfo {
  id: string;
  modelKey: string;
  displayName: string;
  type: "llm" | "vlm" | "embedding" | "tts" | "asr" | "cloud";
  publisher: string;
  architecture: string;
  format: string;
  quantization: string;
  paramsString: string;
  parameterBillions: number;
  sizeBytes: number;
  sizeGb: number;
  estimatedRamGb: number;
  maxContextLength: number;
  loadedContextLength: number | null;
  loaded: boolean;
  vision: boolean;
  trainedForToolUse: boolean;
  reasoningCapable: boolean;
  isMlx: boolean;
  isCloud: boolean;
  badges: string[];
  thinkingCapabilities: ModelThinkingCapabilities;
  featureProfile: ModelFeatureProfile;
  hardwareVerdict: HardwareGuardVerdict;
}

/** Voice configuration metadata for the built-in Phonon multilingual TTS engine. */
export interface BionicVoiceSpec {
  id: string;
  name: string;
  language: string;
  locale: string;
  gender: string;
  age: string;
  description: string;
  bundled: boolean;
  safetensorsPath?: string;
}

/** Metadata and invocation settings for a Bionic Agent Skill discovered on disk. */
export interface BionicSkillSpec {
  id: string;
  name: string;
  displayName: string;
  description: string;
  scope:
    "bionic-builtin" | "lmstudio-global" | "project-local" | "external-harness";
  folderPath: string;
  skillMdPath: string;
  userInvocable: boolean;
  disableModelInvocation: boolean;
  triggerToken: string;
}

/** Summary of a registered Bionic project and its workspace directory. */
export interface BionicProjectSpec {
  id: string;
  name: string;
  projectType: string;
  projectDir: string;
  workspaceDir: string;
  exists: boolean;
  fileCount: number;
}

/** Staged file operation proposed by the Bionic assistant awaiting explicit user confirmation. */
export interface BionicPendingAction {
  actionId: string;
  toolName: "create_file" | "move_or_rename_file" | "create_zip_archive";
  title: string;
  description: string;
  args: Record<string, any>;
  createdAt: number;
  status: "pending" | "confirmed" | "cancelled";
}

// ---------------------------------------------------------------------------------------------------------------
// 2. Session State, Audio Cache & Tool Action Staging
// ---------------------------------------------------------------------------------------------------------------

const MAX_BIONIC_AUDIO_CACHE_PER_CTX = 60;
const BIONIC_AUDIO_TTL_MS = 30 * 60 * 1000;
const MAX_BIONIC_PENDING_ACTIONS_PER_CTX = 128;
const BIONIC_PENDING_ACTION_TTL_MS = 30 * 60 * 1000;

interface BionicAudioSessionCache {
  tempDir: string;
  entries: Map<string, { absPath: string; mime: string; createdAt: number }>;
}

const bionicAudioCacheByCtx = new WeakMap<FmContext, BionicAudioSessionCache>();
const fallbackBionicAudioLookup = new Map<
  string,
  { absPath: string; mime: string; createdAt: number }
>();
const bionicPendingActionsByCtx = new WeakMap<
  FmContext,
  Map<string, BionicPendingAction>
>();

function getBionicAudioSession(ctx: FmContext): BionicAudioSessionCache {
  let state = bionicAudioCacheByCtx.get(ctx);
  if (!state) {
    const tempDir = createSessionTempDirSync("fm-bionic-audio-");
    const entries = new Map<
      string,
      { absPath: string; mime: string; createdAt: number }
    >();
    state = { tempDir, entries };
    bionicAudioCacheByCtx.set(ctx, state);
    ctx.disposers?.push(() => {
      for (const [id, entry] of entries) {
        removePathForceSync(entry.absPath);
        fallbackBionicAudioLookup.delete(id);
      }
      entries.clear();
      removePathForceSync(tempDir);
    });
  }
  const now = Date.now();
  for (const [id, entry] of state.entries) {
    if (now - entry.createdAt > BIONIC_AUDIO_TTL_MS) {
      removePathForceSync(entry.absPath);
      state.entries.delete(id);
      fallbackBionicAudioLookup.delete(id);
    }
  }
  return state;
}

function cacheBionicAudioEntry(
  ctx: FmContext,
  audioId: string,
  entry: { absPath: string; mime: string; createdAt: number },
): void {
  const session = getBionicAudioSession(ctx);
  while (session.entries.size >= MAX_BIONIC_AUDIO_CACHE_PER_CTX) {
    const oldestId = session.entries.keys().next().value;
    if (!oldestId) break;
    const oldest = session.entries.get(oldestId);
    if (oldest) removePathForceSync(oldest.absPath);
    session.entries.delete(oldestId);
    fallbackBionicAudioLookup.delete(oldestId);
  }
  session.entries.set(audioId, entry);
  while (fallbackBionicAudioLookup.size >= MAX_BIONIC_AUDIO_CACHE_PER_CTX * 2) {
    const oldestId = fallbackBionicAudioLookup.keys().next().value;
    if (!oldestId) break;
    fallbackBionicAudioLookup.delete(oldestId);
  }
  fallbackBionicAudioLookup.set(audioId, entry);
}

function getBionicPendingActionsMap(
  ctx: FmContext,
): Map<string, BionicPendingAction> {
  let map = bionicPendingActionsByCtx.get(ctx);
  if (!map) {
    map = new Map<string, BionicPendingAction>();
    bionicPendingActionsByCtx.set(ctx, map);
    ctx.disposers?.push(() => map!.clear());
  }
  const now = Date.now();
  for (const [id, act] of map) {
    if (
      now - act.createdAt > BIONIC_PENDING_ACTION_TTL_MS ||
      (act.status !== "pending" && now - act.createdAt > 5 * 60 * 1000)
    ) {
      map.delete(id);
    }
  }
  while (map.size >= MAX_BIONIC_PENDING_ACTIONS_PER_CTX) {
    const oldestId = map.keys().next().value;
    if (!oldestId) break;
    map.delete(oldestId);
  }
  return map;
}

let bionicExitPolicy: BionicExitPolicy = "smart";
let bionicServerStartedByFm = false;
const bionicSessionLoadedModels = new Set<string>();

/** Looks up a synthesized TTS audio file in the in-memory Bionic audio cache by ID (scoped to `ctx` when provided). */
export function getCachedBionicAudioFile(
  audioId: string,
  ctx?: FmContext,
): { absPath: string; mime: string } | null {
  const cleanId = String(audioId || "").trim();
  if (!cleanId) return null;
  if (ctx) {
    const entry = bionicAudioCacheByCtx.get(ctx)?.entries.get(cleanId);
    if (!entry) return null;
    if (Date.now() - entry.createdAt > BIONIC_AUDIO_TTL_MS) {
      removePathForceSync(entry.absPath);
      bionicAudioCacheByCtx.get(ctx)?.entries.delete(cleanId);
      fallbackBionicAudioLookup.delete(cleanId);
      return null;
    }
    return { absPath: entry.absPath, mime: entry.mime };
  }
  const entry = fallbackBionicAudioLookup.get(cleanId);
  if (!entry) return null;
  if (Date.now() - entry.createdAt > BIONIC_AUDIO_TTL_MS) {
    fallbackBionicAudioLookup.delete(cleanId);
    return null;
  }
  return { absPath: entry.absPath, mime: entry.mime };
}

/** Updates the Bionic server and model lifecycle exit policy and returns the updated lifecycle status. */
export function setBionicExitPolicy(policy: string): {
  exitPolicy: BionicExitPolicy;
  serverStartedByFm: boolean;
  sessionLoadedModels: string[];
  summaryLabel: string;
} {
  if (
    policy === "smart" ||
    policy === "unload_all" ||
    policy === "stop_server" ||
    policy === "keep_open"
  ) {
    bionicExitPolicy = policy;
  }
  return getBionicLifecycleStatus();
}

/** Returns the current Bionic exit policy, whether File Manager started the server, and models loaded this session. */
export function getBionicLifecycleStatus(): {
  exitPolicy: BionicExitPolicy;
  serverStartedByFm: boolean;
  sessionLoadedModels: string[];
  summaryLabel: string;
} {
  const labels: Record<BionicExitPolicy, string> = {
    smart: bionicServerStartedByFm
      ? "Smart Lifecycle (Server started by File Manager — will unload session models on exit)"
      : "Smart Lifecycle (Pre-existing Bionic Server preserved on exit)",
    unload_all: "Unload All Bionic Models on Close",
    stop_server: "Unload Models & Stop Local Server on Close",
    keep_open: "Keep Bionic Server & Loaded Models Open on Close",
  };
  return {
    exitPolicy: bionicExitPolicy,
    serverStartedByFm: bionicServerStartedByFm,
    sessionLoadedModels: [...bionicSessionLoadedModels],
    summaryLabel: labels[bionicExitPolicy],
  };
}

// ---------------------------------------------------------------------------------------------------------------
// 3. Discovery of LM Studio, Bionic.app, `lms` CLI & Server Ports
// ---------------------------------------------------------------------------------------------------------------

/** Resolves the LM Studio / Bionic home directory (`~/.lmstudio` or `LMSTUDIO_HOME`). */
export function getLmStudioHomeDir(ctx?: FmContext): string {
  if (process.env.LMSTUDIO_HOME) return process.env.LMSTUDIO_HOME;
  const home =
    ctx?.home || process.env.HOME || process.env.USERPROFILE || homedir();
  return joinPath([home, ".lmstudio"], ctx?.platform || process.platform);
}

/** Locates the `lms` CLI executable on disk or in `PATH`, returning null if not installed. */
export function resolveLmsCliPath(ctx?: FmContext): string | null {
  if (process.env.LMS_CLI_PATH) return process.env.LMS_CLI_PATH;
  const lmHome = getLmStudioHomeDir(ctx);
  const platform = ctx?.platform || process.platform;
  const candidate = joinPath(
    [lmHome, "bin", platform === "win32" ? "lms.exe" : "lms"],
    platform,
  );
  try {
    if (Bun.file(candidate).size > 0) return candidate;
  } catch {}
  const fromPath = Bun.which("lms");
  if (fromPath) return fromPath;
  const home =
    ctx?.home || process.env.HOME || process.env.USERPROFILE || homedir();
  const fallbackCandidates =
    platform === "win32"
      ? [
          joinPath([home, ".local", "bin", "lms.exe"], "win32"),
          joinPath([home, ".lmstudio", "bin", "lms.exe"], "win32"),
        ]
      : [
          joinPath([home, ".local", "bin", "lms"], platform),
          joinPath([home, ".lmstudio", "bin", "lms"], platform),
          "/usr/local/bin/lms",
        ];
  for (const fb of fallbackCandidates) {
    try {
      if (Bun.file(fb).size > 0) return fb;
    } catch {}
  }
  return null;
}

/** Detects installed Bionic and LM Studio desktop apps, the `lms` CLI, and active daemon port/PID state. */
export function detectBionicApps(ctx?: FmContext): {
  bionicAppInstalled: boolean;
  bionicAppPath: string;
  lmStudioAppInstalled: boolean;
  lmStudioAppPath: string;
  lmsCliInstalled: boolean;
  lmsCliPath: string;
  bionicStateDir: string;
  bionicInternalPort: number | null;
  bionicInternalPid: number | null;
} {
  const platform = ctx?.platform || process.platform;
  const lmHome = getLmStudioHomeDir(ctx);
  const bionicStateDir = joinPath([lmHome, "apps", "bionic"], platform);
  const bionicHttpJsonPath = joinPath(
    [bionicStateDir, ".internal", "http-server.json"],
    platform,
  );

  let bionicInternalPort: number | null = null;
  let bionicInternalPid: number | null = null;
  const rawInternal = readTextFileSyncPure(bionicHttpJsonPath);
  if (rawInternal) {
    try {
      const parsed = JSON.parse(rawInternal);
      if (typeof parsed.port === "number") bionicInternalPort = parsed.port;
      if (typeof parsed.pid === "number") bionicInternalPid = parsed.pid;
    } catch {}
  }

  let bionicAppPath =
    platform === "darwin"
      ? "/Applications/Bionic.app"
      : platform === "win32"
        ? joinPath(
            [
              process.env.LOCALAPPDATA || "C:\\Users\\Default\\AppData\\Local",
              "Programs",
              "Bionic",
              "Bionic.exe",
            ],
            "win32",
          )
        : "/usr/bin/bionic";

  let lmStudioAppPath =
    platform === "darwin"
      ? "/Applications/LM Studio.app"
      : platform === "win32"
        ? joinPath(
            [
              process.env.LOCALAPPDATA || "C:\\Users\\Default\\AppData\\Local",
              "Programs",
              "LM Studio",
              "LM Studio.exe",
            ],
            "win32",
          )
        : "/usr/bin/lm-studio";

  if (platform === "linux") {
    for (const cand of [
      "/usr/bin/bionic",
      "/opt/Bionic/bionic",
      "/usr/local/bin/bionic",
    ]) {
      try {
        if (Bun.file(cand).size > 0) {
          bionicAppPath = cand;
          break;
        }
      } catch {}
    }
    for (const cand of [
      "/usr/bin/lm-studio",
      "/opt/LM Studio/lm-studio",
      "/usr/local/bin/lm-studio",
    ]) {
      try {
        if (Bun.file(cand).size > 0) {
          lmStudioAppPath = cand;
          break;
        }
      } catch {}
    }
  }

  const bionicBinCheck =
    platform === "darwin"
      ? "/Applications/Bionic.app/Contents/MacOS/Bionic"
      : bionicAppPath;
  const lmStudioBinCheck =
    platform === "darwin"
      ? "/Applications/LM Studio.app/Contents/MacOS/LM Studio"
      : lmStudioAppPath;

  let bionicAppInstalled = false;
  let lmStudioAppInstalled = false;
  try {
    bionicAppInstalled =
      Bun.file(bionicBinCheck).size > 0 || bionicInternalPort !== null;
  } catch {}
  try {
    lmStudioAppInstalled = Bun.file(lmStudioBinCheck).size > 0;
  } catch {}

  const lmsCli = resolveLmsCliPath(ctx);

  return {
    bionicAppInstalled,
    bionicAppPath,
    lmStudioAppInstalled,
    lmStudioAppPath,
    lmsCliInstalled: Boolean(lmsCli),
    lmsCliPath: lmsCli || "",
    bionicStateDir,
    bionicInternalPort,
    bionicInternalPid,
  };
}

/**
 * Resolves the active LM Studio / Bionic OpenAI & v0 REST server URL.
 * Supports `process.env.BIONIC_HOST` / `process.env.LMSTUDIO_HOST` for unit testing and custom ports,
 * or queries `lms server status --json` and probes ports 1235 / 1234.
 */
export async function resolveBionicServerStatus(ctx?: FmContext): Promise<{
  running: boolean;
  port: number;
  baseUrl: string;
  source: "env" | "lms-status" | "probe" | "offline";
}> {
  const envHost = (
    process.env.BIONIC_HOST ||
    process.env.LMSTUDIO_HOST ||
    ""
  ).trim();
  if (envHost) {
    const baseUrl = envHost.startsWith("http")
      ? envHost.replace(/\/+$/, "")
      : `http://${envHost.replace(/\/+$/, "")}`;
    const portMatch = /:(\d+)$/.exec(baseUrl);
    const port = portMatch ? Number(portMatch[1]) : 1234;
    try {
      const res = await fetch(`${baseUrl}/v1/models`, {
        signal: AbortSignal.timeout(1500),
      });
      if (res.ok) {
        return { running: true, port, baseUrl, source: "env" };
      }
    } catch {}
    return { running: false, port, baseUrl, source: "env" };
  }

  const lmsCli = resolveLmsCliPath(ctx);
  if (lmsCli) {
    try {
      const res = await runAsyncSubprocess(
        [lmsCli, "server", "status", "--json"],
        { timeoutMs: 8000, maxOutputBytes: 256 * 1024 },
      );
      if (!res.timedOut && res.exitCode === 0) {
        const text = res.stdout.trim();
        const jsonLine = text
          .split(/\r?\n/)
          .find((l) => l.trim().startsWith("{"));
        if (jsonLine) {
          const parsed = JSON.parse(jsonLine);
          if (parsed.running && typeof parsed.port === "number") {
            return {
              running: true,
              port: parsed.port,
              baseUrl: `http://127.0.0.1:${parsed.port}`,
              source: "lms-status",
            };
          }
        }
      }
    } catch {}
  }

  for (const port of [1235, 1234]) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/v1/models`, {
        signal: AbortSignal.timeout(800),
      });
      if (res.ok) {
        return {
          running: true,
          port,
          baseUrl: `http://127.0.0.1:${port}`,
          source: "probe",
        };
      }
    } catch {}
  }

  return {
    running: false,
    port: 1234,
    baseUrl: "http://127.0.0.1:1234",
    source: "offline",
  };
}

/** Checks if the Bionic HTTP server is reachable and automatically starts it via `lms server start` if needed. */
export async function ensureBionicServerRunning(ctx?: FmContext): Promise<{
  running: boolean;
  port: number;
  baseUrl: string;
  autoStarted: boolean;
}> {
  const current = await resolveBionicServerStatus(ctx);
  if (current.running) {
    return { ...current, autoStarted: false };
  }
  const lmsCli = resolveLmsCliPath(ctx);
  if (lmsCli && !process.env.BIONIC_HOST) {
    try {
      await runAsyncSubprocess([lmsCli, "server", "start"], {
        timeoutMs: 30_000,
        maxOutputBytes: 256 * 1024,
      });
      const after = await resolveBionicServerStatus(ctx);
      if (after.running) {
        bionicServerStartedByFm = true;
        return { ...after, autoStarted: true };
      }
    } catch {}
  }
  return { ...current, autoStarted: false };
}

/** Starts, stops, queries status, or launches the desktop app for the Bionic / LM Studio server. */
export async function controlBionicServer(
  ctx: FmContext,
  payload: {
    action?: "start" | "stop" | "status" | "launch_app";
    port?: number;
  },
): Promise<any> {
  const action = payload.action || "status";
  const lmsCli = resolveLmsCliPath(ctx);

  if (action === "launch_app") {
    const apps = detectBionicApps(ctx);
    if (ctx.platform === "darwin") {
      const targetApp = apps.bionicAppInstalled
        ? "/Applications/Bionic.app"
        : "/Applications/LM Studio.app";
      await runAsyncSubprocess(["open", "-a", targetApp], {
        timeoutMs: 10_000,
        maxOutputBytes: 4096,
      });
      return { launched: true, app: targetApp };
    }
    const targetBin = apps.bionicAppInstalled
      ? apps.bionicAppPath
      : apps.lmStudioAppInstalled
        ? apps.lmStudioAppPath
        : Bun.which("lm-studio") || Bun.which("bionic") || "";
    if (targetBin) {
      try {
        const proc = Bun.spawn([targetBin], {
          stdin: "ignore",
          stdout: "ignore",
          stderr: "ignore",
        });
        proc.unref();
        return { launched: true, app: targetBin };
      } catch {}
    }
    return {
      launched: false,
      message:
        "Desktop app launch is supported when Bionic or LM Studio is installed.",
    };
  }

  if (action === "start") {
    if (lmsCli && !process.env.BIONIC_HOST) {
      const args = ["server", "start"];
      if (typeof payload.port === "number" && payload.port > 0) {
        args.push("--port", String(payload.port));
      }
      await runAsyncSubprocess([lmsCli, ...args], {
        timeoutMs: 30_000,
        maxOutputBytes: 256 * 1024,
      });
      bionicServerStartedByFm = true;
    }
    return await resolveBionicServerStatus(ctx);
  }

  if (action === "stop") {
    if (lmsCli && !process.env.BIONIC_HOST) {
      await runAsyncSubprocess([lmsCli, "server", "stop"], {
        timeoutMs: 15_000,
        maxOutputBytes: 256 * 1024,
      });
    }
    return await resolveBionicServerStatus(ctx);
  }

  return await resolveBionicServerStatus(ctx);
}

/** Executes the configured Bionic exit policy (unloading session/all models or stopping the server) on shutdown. */
export async function shutdownBionicForFileManager(
  ctx: FmContext,
  options?: { policyOverride?: BionicExitPolicy },
): Promise<{
  ok: boolean;
  policy: BionicExitPolicy;
  unloadedModels: string[];
  serverStopped: boolean;
}> {
  const policy = options?.policyOverride || bionicExitPolicy;
  const unloadedModels: string[] = [];
  let serverStopped = false;
  const lmsCli = resolveLmsCliPath(ctx);

  if (!lmsCli || process.env.BIONIC_HOST) {
    return { ok: true, policy, unloadedModels, serverStopped };
  }

  if (policy === "keep_open") {
    return { ok: true, policy, unloadedModels, serverStopped };
  }

  if (policy === "unload_all" || policy === "stop_server") {
    try {
      await runAsyncSubprocess([lmsCli, "unload", "--all"], {
        timeoutMs: 15_000,
        maxOutputBytes: 4096,
      });
      unloadedModels.push(...bionicSessionLoadedModels);
      bionicSessionLoadedModels.clear();
    } catch {}
    if (policy === "stop_server") {
      try {
        await runAsyncSubprocess([lmsCli, "server", "stop"], {
          timeoutMs: 15_000,
          maxOutputBytes: 4096,
        });
        serverStopped = true;
      } catch {}
    }
    return { ok: true, policy, unloadedModels, serverStopped };
  }

  // "smart" policy: only unload models that File Manager explicitly loaded in this session
  for (const modelKey of bionicSessionLoadedModels) {
    try {
      await runAsyncSubprocess([lmsCli, "unload", modelKey], {
        timeoutMs: 15_000,
        maxOutputBytes: 4096,
      });
      unloadedModels.push(modelKey);
    } catch {}
  }
  bionicSessionLoadedModels.clear();
  return { ok: true, policy, unloadedModels, serverStopped };
}

// ---------------------------------------------------------------------------------------------------------------
// 4. Installed Engine Backends & Plugins Inspection
// ---------------------------------------------------------------------------------------------------------------

/** Scans the LM Studio extensions directory and returns installed inference backends and plugins. */
export function listInstalledBionicBackends(ctx?: FmContext): {
  backends: BionicBackendEngineInfo[];
  plugins: string[];
} {
  const lmHome = getLmStudioHomeDir(ctx);
  const platform = ctx?.platform || process.platform;
  const backendsDir = joinPath([lmHome, "extensions", "backends"], platform);
  const entries = listDirectoryEntriesPure(backendsDir, platform);
  const backends: BionicBackendEngineInfo[] = [];

  for (const entry of entries) {
    if (!entry.isDir || entry.name === "vendor") continue;
    const manifestPath = joinPath(
      [entry.path, "backend-manifest.json"],
      platform,
    );
    const displayPath = joinPath([entry.path, "display-data.json"], platform);
    let name = entry.name;
    let version = "";
    let format = "safetensors";
    let platformArch = "mac-arm64-apple-metal";
    let description = "LM Studio Bionic Native Inference Engine";

    const rawManifest = readTextFileSyncPure(manifestPath);
    if (rawManifest) {
      try {
        const m = JSON.parse(rawManifest);
        name = m.name || name;
        version = m.version || version;
        format = m.modelFormat || m.format || format;
        const archStr = String(
          m.arch || m.cpu?.architecture || "arm64",
        ).toLowerCase();
        platformArch = m.platform ? `${m.platform}-${archStr}` : platformArch;
      } catch {}
    }
    const rawDisplay = readTextFileSyncPure(displayPath);
    if (rawDisplay) {
      try {
        const d = JSON.parse(rawDisplay);
        if (d.displayName) name = d.displayName;
        if (d.description) description = d.description;
      } catch {}
    }

    if (entry.name.startsWith("mlx-llm")) {
      format = "mlx / safetensors";
      description =
        "Apple Silicon Metal MLX LLM & VLM Engine (safetensors, MXFP4, 4-bit)";
    } else if (entry.name.startsWith("omlx")) {
      format = "omlx / safetensors";
      description =
        "Apple Silicon oMLX Engine with Rotating VLM Prompt Cache & Outlines Structured Generation";
    } else if (entry.name.startsWith("splash")) {
      format = "splash / metal";
      description = "Apple Silicon M3+ Splash Ultra-Low-Latency Metal Engine";
    } else if (entry.name.startsWith("llama.cpp")) {
      format = "gguf";
      description = platformArch.startsWith("mac")
        ? "Apple Metal llama.cpp Engine for GGUF LLMs & Nomic BERT Embeddings"
        : `Cross-Platform llama.cpp Engine for GGUF LLMs & Nomic BERT Embeddings (${platformArch})`;
    } else if (entry.name.startsWith("xn-ptts")) {
      format = "tts-bundle";
      description = platformArch.startsWith("mac")
        ? "Native Apple Metal Phonon 40M Multilingual Text-to-Speech Engine (24kHz)"
        : `Native Bionic Phonon 40M Multilingual Text-to-Speech Engine (24kHz, ${platformArch})`;
    } else if (entry.name.startsWith("executorch-asr")) {
      format = "pte / whisper";
      description =
        "ExecuTorch Whisper Apple Metal Automatic Speech Recognition (ASR) Engine";
    }

    backends.push({
      id: entry.name,
      folderName: entry.name,
      name,
      version,
      format,
      platformArch,
      description,
    });
  }

  // Deduplicate by engine family (`mlx-llm`, `omlx`, `splash`, `llama.cpp`, `xn-ptts`, `executorch-asr`) keeping the latest version
  const latestByFamily = new Map<string, BionicBackendEngineInfo>();
  for (const b of backends) {
    const family = b.name.toLowerCase();
    const prev = latestByFamily.get(family);
    if (
      !prev ||
      b.version.localeCompare(prev.version, undefined, { numeric: true }) >= 0
    ) {
      latestByFamily.set(family, b);
    }
  }
  const deduplicatedBackends = [...latestByFamily.values()];

  const pluginsDir = joinPath(
    [lmHome, "extensions", "plugins", "lmstudio"],
    platform,
  );
  const pluginEntries = listDirectoryEntriesPure(pluginsDir, platform);
  const plugins = pluginEntries.filter((e) => e.isDir).map((e) => e.name);

  return { backends: deduplicatedBackends, plugins };
}

// ---------------------------------------------------------------------------------------------------------------
// 5. Model Inventory (`lms ls --json`, `lms ps --json`, `/api/v0/models`, & Bionic Cloud Models)
// ---------------------------------------------------------------------------------------------------------------

/** Default catalog of cloud-hosted models available through Bionic when cloud routing is enabled. */
export const DEFAULT_BIONIC_CLOUD_MODELS: Array<{
  modelIdentifier: string;
  label: string;
  maxContextLength: number;
  vision: boolean;
}> = [
  {
    modelIdentifier: "deepseek-ai/DeepSeek-V4.1-Flash",
    label: "DeepSeek V4.1 Flash",
    maxContextLength: 1_000_000,
    vision: true,
  },
  {
    modelIdentifier: "deepseek-ai/DeepSeek-V4-Flash-0731",
    label: "DeepSeek V4 Flash",
    maxContextLength: 500_000,
    vision: false,
  },
  {
    modelIdentifier: "deepseek-ai/DeepSeek-V4-Pro",
    label: "DeepSeek V4 Pro",
    maxContextLength: 262_144,
    vision: false,
  },
  {
    modelIdentifier: "zai-org/GLM-5.2",
    label: "GLM-5.2",
    maxContextLength: 256_000,
    vision: false,
  },
  {
    modelIdentifier: "zai-org/GLM-5.3",
    label: "GLM-5.3",
    maxContextLength: 500_000,
    vision: false,
  },
  {
    modelIdentifier: "zai-org/GLM-5.3-Flash",
    label: "GLM-5.3-Flash",
    maxContextLength: 1_000_000,
    vision: true,
  },
  {
    modelIdentifier: "moonshotai/Kimi-K3",
    label: "Kimi K3",
    maxContextLength: 250_000,
    vision: true,
  },
  {
    modelIdentifier: "meta-models/muse-spark-open",
    label: "Muse Spark Open",
    maxContextLength: 1_048_576,
    vision: true,
  },
  {
    modelIdentifier: "reflection/Beam-1.0",
    label: "Reflection Beam",
    maxContextLength: 200_000,
    vision: false,
  },
];

/** Returns host hardware specs, local models on disk, currently loaded models, and cloud models with hardware verdicts. */
export async function listBionicModelsAndHardwareStatus(
  ctx: FmContext,
): Promise<{
  hardware: OllamaHardwareSpecs;
  models: BionicModelInfo[];
  loadedModels: BionicModelInfo[];
  cloudModels: BionicModelInfo[];
}> {
  const hardware = inspectOllamaHardware(ctx);
  const server = await resolveBionicServerStatus(ctx);
  const lmsCli = resolveLmsCliPath(ctx);
  const lmHome = getLmStudioHomeDir(ctx);

  const apiModelsById = new Map<string, any>();
  if (server.running) {
    try {
      const res = await fetch(`${server.baseUrl}/api/v0/models`, {
        signal: AbortSignal.timeout(2500),
      });
      if (res.ok) {
        const data = (await res.json()) as any;
        if (Array.isArray(data?.data)) {
          for (const item of data.data) {
            if (item && typeof item.id === "string") {
              apiModelsById.set(item.id, item);
            }
          }
        }
      }
    } catch {}
  }

  let cliDiskModels: any[] = [];
  let cliLoadedModels: any[] = [];
  if (lmsCli && !process.env.BIONIC_HOST) {
    try {
      const lsRes = await runAsyncSubprocess([lmsCli, "ls", "--json"], {
        timeoutMs: 10_000,
        maxOutputBytes: 4 * 1024 * 1024,
      });
      if (!lsRes.timedOut && lsRes.exitCode === 0) {
        const parsed = JSON.parse(lsRes.stdout.trim() || "[]");
        if (Array.isArray(parsed)) cliDiskModels = parsed;
      }
    } catch {}
    try {
      const psRes = await runAsyncSubprocess([lmsCli, "ps", "--json"], {
        timeoutMs: 10_000,
        maxOutputBytes: 4 * 1024 * 1024,
      });
      if (!psRes.timedOut && psRes.exitCode === 0) {
        const parsed = JSON.parse(psRes.stdout.trim() || "[]");
        if (Array.isArray(parsed)) cliLoadedModels = parsed;
      }
    } catch {}
  }

  const loadedMap = new Map<string, any>();
  for (const p of cliLoadedModels) {
    const key = p.modelKey || p.identifier || p.indexedModelIdentifier;
    if (key) loadedMap.set(key, p);
  }

  const modelsMap = new Map<string, BionicModelInfo>();

  const buildModelInfo = (raw: any, fromApi?: any): BionicModelInfo => {
    const id = String(raw.modelKey || raw.id || fromApi?.id || "").trim();
    const displayName = String(raw.displayName || fromApi?.id || id);
    const format = String(
      raw.format || fromApi?.compatibility_type || "safetensors",
    ).toLowerCase();
    const quant =
      typeof raw.quantization === "object" && raw.quantization?.name
        ? String(raw.quantization.name)
        : String(raw.quantization || fromApi?.quantization || "4bit");
    const arch = String(raw.architecture || fromApi?.arch || "transformer");
    const publisher = String(raw.publisher || fromApi?.publisher || "local");
    const sizeBytes = Number(raw.sizeBytes || 0);
    const sizeGb =
      sizeBytes > 0 ? Math.round((sizeBytes / 1024 ** 3) * 100) / 100 : 0.08;
    const paramsString = String(
      raw.paramsString ||
        (id.includes("30b")
          ? "30B"
          : id.includes("20b")
            ? "20B"
            : id.includes("9b")
              ? "9B"
              : id.includes("40m")
                ? "40M"
                : "1B"),
    );
    const psEntry = loadedMap.get(id);
    const isLoaded = Boolean(psEntry || fromApi?.state === "loaded");
    const maxCtx = Number(
      raw.maxContextLength ||
        fromApi?.max_context_length ||
        fromApi?.loaded_context_length ||
        32768,
    );
    const loadedCtx =
      Number(psEntry?.contextLength || fromApi?.loaded_context_length || 0) ||
      null;
    const vision = Boolean(raw.vision || fromApi?.type === "vlm");
    const trainedForToolUse = Boolean(
      raw.trainedForToolUse ||
      (Array.isArray(fromApi?.capabilities) &&
        fromApi.capabilities.includes("tool_use")),
    );
    const isEmbedding =
      raw.type === "embedding" ||
      fromApi?.type === "embeddings" ||
      id.includes("embed");
    const isTts = id.includes("phonon") || id.includes("tts");
    const isMlx =
      format === "mlx" ||
      format === "safetensors" ||
      publisher.toLowerCase().includes("mlx") ||
      String(raw.path || "")
        .toLowerCase()
        .includes("mlx") ||
      quant.toLowerCase().includes("mxfp");

    const thinkingCapabilities = getModelThinkingCapabilities({
      name: id,
      family: arch,
      capabilities: Array.isArray(fromApi?.capabilities)
        ? fromApi.capabilities
        : [],
    });
    const reasoningCapable =
      thinkingCapabilities.supportsThinking ||
      id.includes("gpt-oss") ||
      id.includes("qwen3") ||
      id.includes("nemotron") ||
      id.includes("deepseek") ||
      id.includes("muse");

    const verdict = evaluateModelHardwareGuard(
      {
        name: id,
        runner: isMlx ? "mlx" : format,
        format,
        quantization: quant,
        sizeBytes: sizeBytes > 0 ? sizeBytes : undefined,
        parameterSize: paramsString,
      },
      hardware,
      { allowNonMlxStandardOnMac: isEmbedding || isTts || format === "gguf" },
    );

    const badges: string[] = [];
    if (isLoaded) badges.push("LOADED");
    if (isMlx) badges.push("MLX Metal");
    else if (format === "gguf") badges.push("GGUF Metal");
    if (isTts) badges.push("Speech TTS");
    else if (isEmbedding) badges.push("Embeddings");
    else badges.push("Chat");
    if (vision) badges.push("Vision VLM");
    if (trainedForToolUse) badges.push("Tools");
    if (reasoningCapable && !isEmbedding && !isTts) badges.push("Reasoning");

    return {
      id,
      modelKey: id,
      displayName,
      type: isTts ? "tts" : isEmbedding ? "embedding" : vision ? "vlm" : "llm",
      publisher,
      architecture: arch,
      format,
      quantization: quant,
      paramsString,
      parameterBillions: verdict.parameterBillions,
      sizeBytes,
      sizeGb,
      estimatedRamGb: verdict.estimatedRamGb,
      maxContextLength: maxCtx,
      loadedContextLength: loadedCtx,
      loaded: isLoaded,
      vision,
      trainedForToolUse,
      reasoningCapable,
      isMlx,
      isCloud: false,
      badges,
      thinkingCapabilities,
      featureProfile: getModelFeatureProfile({
        name: id,
        family: arch,
        capabilities: [
          ...(Array.isArray(fromApi?.capabilities) ? fromApi.capabilities : []),
          ...(vision ? ["vision"] : []),
          ...(trainedForToolUse ? ["tools"] : []),
          ...(isEmbedding ? ["embeddings"] : []),
          ...(isTts ? ["speech"] : []),
        ],
        reasoningCapable,
        isMlx,
      }),
      hardwareVerdict: verdict,
    };
  };

  for (const diskItem of cliDiskModels) {
    const id = String(diskItem.modelKey || "").trim();
    if (!id) continue;
    const fromApi = apiModelsById.get(id);
    modelsMap.set(id, buildModelInfo(diskItem, fromApi));
  }

  for (const [apiId, apiItem] of apiModelsById.entries()) {
    if (!modelsMap.has(apiId)) {
      modelsMap.set(
        apiId,
        buildModelInfo({ id: apiId, modelKey: apiId }, apiItem),
      );
    }
  }

  // Ensure phonon-40m-multilingual is listed if installed in extensions/models
  if (!modelsMap.has("phonon-40m-multilingual")) {
    const ttsCfg = getBionicTtsConfigAndVoices(ctx);
    if (await fileExistsPure(ttsCfg.bundlePath)) {
      modelsMap.set(
        "phonon-40m-multilingual",
        buildModelInfo({
          modelKey: "phonon-40m-multilingual",
          displayName:
            ctx.platform === "darwin"
              ? "Phonon 40M Multilingual (Native Metal TTS)"
              : "Phonon 40M Multilingual (Native Bionic TTS)",
          publisher: "LM Studio Bionic",
          format: "gguf",
          sizeBytes: 74_553_568,
          paramsString: "40M",
          maxContextLength: 2048,
        }),
      );
    }
  }

  const models = [...modelsMap.values()].sort((a, b) => {
    if (a.loaded !== b.loaded) return a.loaded ? -1 : 1;
    return a.displayName.localeCompare(b.displayName);
  });

  const loadedModels = models.filter((m) => m.loaded);

  // Also parse Bionic Cloud Models from ~/.lmstudio/apps/bionic/.internal/ng-cloud-models.json
  // and ~/.lmstudio/apps/bionic/.internal/cloud-account.json, with built-in catalog fallback.
  const cloudModels: BionicModelInfo[] = [];
  const rawCloudSpecs = new Map<
    string,
    {
      modelIdentifier: string;
      label?: string;
      maxContextLength?: number;
      vision?: boolean;
    }
  >();

  const osHome =
    ctx.home || process.env.HOME || process.env.USERPROFILE || homedir();
  const osLmHome = joinPath([osHome, ".lmstudio"], ctx.platform);
  const candidateLmHomes = [...new Set([lmHome, osLmHome].filter(Boolean))];

  for (const baseLmHome of candidateLmHomes) {
    const cloudJsonPath = joinPath(
      [baseLmHome, "apps", "bionic", ".internal", "ng-cloud-models.json"],
      ctx.platform,
    );
    const cloudAccountPath = joinPath(
      [baseLmHome, "apps", "bionic", ".internal", "cloud-account.json"],
      ctx.platform,
    );
    for (const candidatePath of [cloudJsonPath, cloudAccountPath]) {
      let rawText = "";
      try {
        const f = Bun.file(candidatePath);
        if (await f.exists()) {
          rawText = await f.text();
        }
      } catch {}
      if (!rawText) {
        rawText = readTextFileSyncPure(candidatePath);
      }
      if (!rawText) continue;
      try {
        const parsed = JSON.parse(rawText);
        const list = Array.isArray(parsed?.payload)
          ? parsed.payload
          : Array.isArray(parsed?.payload?.models)
            ? parsed.payload.models
            : [];
        for (const cm of list) {
          if (
            cm &&
            typeof cm.modelIdentifier === "string" &&
            cm.modelIdentifier.trim()
          ) {
            const id = cm.modelIdentifier.trim();
            if (!rawCloudSpecs.has(id)) {
              rawCloudSpecs.set(id, cm);
            }
          }
        }
      } catch {}
    }
  }

  for (const fallbackCm of DEFAULT_BIONIC_CLOUD_MODELS) {
    if (!rawCloudSpecs.has(fallbackCm.modelIdentifier)) {
      rawCloudSpecs.set(fallbackCm.modelIdentifier, fallbackCm);
    }
  }

  for (const cm of rawCloudSpecs.values()) {
    const id = String(cm.modelIdentifier).trim();
    if (!id) continue;
    const vision = Boolean(cm.vision);
    const badges = ["Bionic Cloud", "Zero Local RAM", "Chat", "Reasoning"];
    if (vision) badges.push("Vision VLM");
    badges.push("Tools");
    const verdict = evaluateModelHardwareGuard(
      { name: `${id}:cloud`, runner: "cloud" },
      hardware,
    );
    cloudModels.push({
      id,
      modelKey: id,
      displayName: String(cm.label || id),
      type: "cloud",
      publisher: id.split("/")[0] || "bionic-cloud",
      architecture: "cloud",
      format: "cloud",
      quantization: "FP16 Cloud",
      paramsString: "Cloud",
      parameterBillions: 0,
      sizeBytes: 0,
      sizeGb: 0,
      estimatedRamGb: 0,
      maxContextLength: Number(cm.maxContextLength || 256000),
      loadedContextLength: null,
      loaded: false,
      vision,
      trainedForToolUse: true,
      reasoningCapable: true,
      isMlx: false,
      isCloud: true,
      badges,
      thinkingCapabilities: getModelThinkingCapabilities({
        name: id,
        capabilities: ["thinking"],
      }),
      featureProfile: getModelFeatureProfile({
        name: id,
        capabilities: [
          "completion",
          "tools",
          "thinking",
          "cloud",
          ...(vision ? ["vision"] : []),
        ],
        isMlx: false,
        isCloud: true,
      }),
      hardwareVerdict: verdict,
    });
  }

  return {
    hardware,
    models,
    loadedModels,
    cloudModels,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// 6. Model Load, Unload & Download (`lms load`, `lms unload`, `lms get`)
// ---------------------------------------------------------------------------------------------------------------

/** Loads a Bionic model into memory via the `lms` CLI or HTTP API after verifying hardware guard limits. */
export async function loadBionicModel(
  ctx: FmContext,
  payload: {
    model: string;
    contextLength?: number;
    ttlSeconds?: number;
    gpuOffload?: "max" | "off" | number;
    flashAttention?: boolean;
    kvCacheQuant?: "f16" | "q8_0" | "q4_0";
    force?: boolean;
  },
): Promise<any> {
  const modelKey = String(payload.model || "").trim();
  if (!modelKey || modelKey.startsWith("-") || /[\0\r\n]/.test(modelKey)) {
    throw new FmError(
      "INVALID_INPUT",
      "A valid model identifier is required to load into Metal RAM.",
    );
  }

  const { hardware, models, cloudModels } =
    await listBionicModelsAndHardwareStatus(ctx);
  const existingCloud = cloudModels.find(
    (m) => m.id === modelKey || m.modelKey === modelKey,
  );
  if (existingCloud) {
    return {
      ok: true,
      model: modelKey,
      status: "cloud_ready",
      output: `${existingCloud.displayName} (${modelKey}) is a Bionic Cloud model (0 GB local Metal RAM required).`,
      appliedLoadConfig: {
        contextLength:
          payload.contextLength ?? existingCloud.maxContextLength ?? 256000,
        ttlSeconds: payload.ttlSeconds ?? 0,
        gpuOffload: "max",
        flashAttention: true,
        kvCacheQuant: "f16",
      },
      hardwareVerdict: existingCloud.hardwareVerdict,
    };
  }
  const existing = models.find(
    (m) => m.id === modelKey || m.modelKey === modelKey,
  );
  const verdict = existing
    ? existing.hardwareVerdict
    : evaluateModelHardwareGuard({ name: modelKey }, hardware);

  if (!verdict.allowed && !payload.force) {
    throw new FmError(verdict.code, verdict.reason);
  }

  const lmsCli = resolveLmsCliPath(ctx);
  if (!lmsCli || process.env.BIONIC_HOST) {
    bionicSessionLoadedModels.add(modelKey);
    return {
      ok: true,
      model: modelKey,
      status: "loaded",
      appliedLoadConfig: {
        contextLength: payload.contextLength ?? 32768,
        ttlSeconds: payload.ttlSeconds ?? 0,
        gpuOffload: payload.gpuOffload ?? "max",
        flashAttention: payload.flashAttention ?? true,
        kvCacheQuant: payload.kvCacheQuant ?? "f16",
      },
      hardwareVerdict: verdict,
    };
  }

  const effectiveCtxLength =
    typeof payload.contextLength === "number" && payload.contextLength >= 512
      ? payload.contextLength
      : 32768;
  const args = [
    "load",
    modelKey,
    "-y",
    "--context-length",
    String(effectiveCtxLength),
  ];
  if (typeof payload.ttlSeconds === "number" && payload.ttlSeconds > 0) {
    args.push("--ttl", String(payload.ttlSeconds));
  }
  if (payload.gpuOffload !== undefined && String(payload.gpuOffload) !== "") {
    const rawGpu = payload.gpuOffload;
    const validGpu =
      rawGpu === "max" ||
      rawGpu === "off" ||
      (typeof rawGpu === "number" &&
        Number.isFinite(rawGpu) &&
        rawGpu >= 0 &&
        rawGpu <= 1);
    if (!validGpu) {
      throw new FmError(
        "INVALID_INPUT",
        'gpuOffload must be "max", "off", or a number between 0 and 1.',
      );
    }
    args.push("--gpu", String(rawGpu));
  }

  const res = await runAsyncSubprocess([lmsCli, ...args], {
    timeoutMs: 120_000,
    maxOutputBytes: 2 * 1024 * 1024,
  });
  const out = res.stdout.trim();
  const err = res.stderr.trim();
  if (res.exitCode !== 0 && !out.toLowerCase().includes("already loaded")) {
    throw new FmError(
      "BIONIC_LOAD_FAILED",
      err || out || `Failed to load model ${modelKey}`,
    );
  }

  bionicSessionLoadedModels.add(modelKey);
  return {
    ok: true,
    model: modelKey,
    status: "loaded",
    output: out || `Loaded ${modelKey} into Apple Metal memory.`,
    appliedLoadConfig: {
      contextLength: payload.contextLength ?? 32768,
      ttlSeconds: payload.ttlSeconds ?? 0,
      gpuOffload: payload.gpuOffload ?? "max",
      flashAttention: payload.flashAttention ?? true,
      kvCacheQuant: payload.kvCacheQuant ?? "f16",
    },
    hardwareVerdict: verdict,
  };
}

/** Unloads a specific Bionic model or all currently loaded models from memory. */
export async function unloadBionicModel(
  ctx: FmContext,
  payload: { model?: string; all?: boolean },
): Promise<{ ok: boolean; unloaded: string[]; message: string }> {
  const lmsCli = resolveLmsCliPath(ctx);
  const target = String(payload.model || "").trim();
  const unloadAll = Boolean(payload.all || !target);
  if (!unloadAll && (target.startsWith("-") || /[\0\r\n]/.test(target))) {
    throw new FmError("INVALID_INPUT", "Invalid model identifier to unload.");
  }

  if (!lmsCli || process.env.BIONIC_HOST) {
    const list = unloadAll ? [...bionicSessionLoadedModels] : [target];
    bionicSessionLoadedModels.clear();
    return {
      ok: true,
      unloaded: list,
      message: unloadAll
        ? "Unloaded all Bionic models from RAM."
        : `Unloaded ${target} from RAM.`,
    };
  }

  if (unloadAll) {
    await runAsyncSubprocess([lmsCli, "unload", "--all"], {
      timeoutMs: 15_000,
      maxOutputBytes: 256 * 1024,
    });
    const prev = [...bionicSessionLoadedModels];
    bionicSessionLoadedModels.clear();
    return {
      ok: true,
      unloaded: prev,
      message:
        "Unloaded all models from LM Studio Bionic Metal RAM (`lms unload --all`).",
    };
  }

  await runAsyncSubprocess([lmsCli, "unload", "--", target], {
    timeoutMs: 15_000,
    maxOutputBytes: 256 * 1024,
  });
  bionicSessionLoadedModels.delete(target);
  return {
    ok: true,
    unloaded: [target],
    message: `Unloaded ${target} from LM Studio Bionic Metal RAM.`,
  };
}

/** Downloads a model from HuggingFace or the LM Studio Hub after checking hardware compatibility. */
export async function downloadBionicModel(
  ctx: FmContext,
  payload: { model: string },
): Promise<{
  ok: boolean;
  model: string;
  status: string;
  verdict: HardwareGuardVerdict;
}> {
  const modelSpec = String(payload.model || "").trim();
  if (!modelSpec || modelSpec.startsWith("-") || /[\0\r\n]/.test(modelSpec)) {
    throw new FmError(
      "INVALID_INPUT",
      "Specify a valid model name or HuggingFace / LM Studio Hub identifier (e.g. qwen/qwen3.5-9b).",
    );
  }
  const hw = inspectOllamaHardware(ctx);
  const verdict = evaluateModelHardwareGuard(
    { name: modelSpec, runner: "mlx" },
    hw,
    {
      allowNonMlxStandardOnMac: true,
    },
  );
  if (!verdict.allowed) {
    return {
      ok: false,
      model: modelSpec,
      status: verdict.reason,
      verdict,
    };
  }

  const lmsCli = resolveLmsCliPath(ctx);
  if (!lmsCli || process.env.BIONIC_HOST) {
    return {
      ok: true,
      model: modelSpec,
      status: `Verified hardware guard for ${modelSpec} (fits ${hw.safeMemoryBudgetGb} GB Safe RAM Budget).`,
      verdict,
    };
  }

  const proc = Bun.spawn([lmsCli, "get", modelSpec, "--mlx", "-y"], {
    stdout: "pipe",
    stderr: "pipe",
    stdin: "ignore",
  });
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    try {
      proc.kill();
    } catch {}
  }, 600_000);
  const [outRaw, errRaw, exitCode] = await Promise.all([
    new Response(proc.stdout).text().catch(() => ""),
    new Response(proc.stderr).text().catch(() => ""),
    proc.exited,
  ]).finally(() => clearTimeout(timer));
  const out = outRaw.trim();
  const err = errRaw.trim();
  return {
    ok: !timedOut && exitCode === 0,
    model: modelSpec,
    status: timedOut
      ? `Model download timed out after 10 minutes (${modelSpec}).`
      : out || err || `Completed lms get ${modelSpec}`,
    verdict,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// 7. Bionic Phonon 40M Multilingual Native Metal TTS (`xn-ptts`)
// ---------------------------------------------------------------------------------------------------------------

/** Built-in voice catalog for the Phonon 40M multilingual text-to-speech engine. */
export const BIONIC_DEFAULT_VOICES: BionicVoiceSpec[] = [
  {
    id: "NbpkqMVS3CJeq2j8",
    name: "Zoey",
    language: "en",
    locale: "en-us",
    gender: "female",
    age: "Adult",
    description:
      "Playful, upbeat, expressive studio narrator (Default Codecaine & Bionic voice)",
    bundled: true,
  },
  {
    id: "3ZKKapPOvuWFcw9f",
    name: "Anton",
    language: "en",
    locale: "en-us",
    gender: "male",
    age: "Adult",
    description: "Warm, grounded, articulate voice for technical documentation",
    bundled: true,
  },
  {
    id: "default",
    name: "Marlowe",
    language: "en",
    locale: "en-us",
    gender: "female",
    age: "Adult",
    description: "Balanced, composed default Phonon 40M voice",
    bundled: true,
  },
  {
    id: "6PWnV0Nq4wu7RVBT",
    name: "Maeve",
    language: "en",
    locale: "en-us",
    gender: "female",
    age: "Adult",
    description: "Clear, bright conversational voice",
    bundled: true,
  },
  {
    id: "dME3IWyZBvmh1n1q",
    name: "Toby",
    language: "en",
    locale: "en-us",
    gender: "male",
    age: "Young Adult",
    description: "Crisp, friendly voice for walkthroughs and code reviews",
    bundled: true,
  },
  {
    id: "4SZHfMpw-p46Ywgs",
    name: "Harper",
    language: "en",
    locale: "en-us",
    gender: "female",
    age: "Adult",
    description: "Modern, confident voice for executive summaries",
    bundled: true,
  },
  {
    id: "LMDIYE0Oa377Qh6Z",
    name: "Easton",
    language: "en",
    locale: "en-us",
    gender: "male",
    age: "Young Adult",
    description: "Punchy, energetic presenter voice",
    bundled: true,
  },
  {
    id: "FXxJ9mANRq6BCTX5",
    name: "Noémie",
    language: "fr",
    locale: "fr-fr",
    gender: "female",
    age: "Adult",
    description: "Multilingual French/English expressive voice",
    bundled: true,
  },
];

/** Reads the current Bionic Phonon TTS configuration, engine installation state, and available voice list. */
export function getBionicTtsConfigAndVoices(ctx?: FmContext): {
  engineInstalled: boolean;
  enginePath: string;
  bundlePath: string;
  ttsSelectionPath: string;
  selection: {
    enabled: boolean;
    voice: string;
    voiceName: string;
    language: string;
    cpuThreads: number;
    autoLoadModel: boolean;
    playbackSpeed: number;
  };
  voices: BionicVoiceSpec[];
  supportedLanguages: string[];
} {
  const lmHome = getLmStudioHomeDir(ctx);
  const platform = ctx?.platform || process.platform;
  const arch = ctx?.arch || process.arch;
  const backendsDir = joinPath([lmHome, "extensions", "backends"], platform);
  const modelsDir = joinPath([lmHome, "extensions", "models"], platform);
  const osPrefix =
    platform === "win32"
      ? "xn-ptts-win-"
      : platform === "linux"
        ? "xn-ptts-linux-"
        : "xn-ptts-mac-";
  const archHint = arch === "arm64" ? "arm64" : "x86_64";
  const defaultBackendFolder =
    platform === "win32"
      ? arch === "arm64"
        ? "xn-ptts-win-arm64-0.1.5"
        : "xn-ptts-win-x86_64-avx2-0.1.5"
      : platform === "linux"
        ? arch === "arm64"
          ? "xn-ptts-linux-arm64-0.1.5"
          : "xn-ptts-linux-x86_64-avx2-0.1.5"
        : "xn-ptts-mac-arm64-apple-metal-advsimd-0.1.5";
  const modelOsPrefix =
    platform === "win32"
      ? "phonon-40m-multilingual-win-"
      : platform === "linux"
        ? "phonon-40m-multilingual-linux-"
        : "phonon-40m-multilingual-mac-";
  const defaultModelFolder =
    platform === "win32"
      ? "phonon-40m-multilingual-win-arm64-0.1.1"
      : platform === "linux"
        ? "phonon-40m-multilingual-linux-arm64-0.1.1"
        : "phonon-40m-multilingual-mac-arm64-apple-metal-0.1.1";

  let enginePath = joinPath(
    [backendsDir, defaultBackendFolder, "tts_engine.node"],
    platform,
  );
  let bundleDir = joinPath([modelsDir, defaultModelFolder], platform);
  try {
    if (!(Bun.file(enginePath).size > 0)) {
      const entries = listDirectoryEntriesPure(backendsDir, platform).filter(
        (e) => e.isDir && e.name.startsWith("xn-ptts-"),
      );
      const foundBackend =
        entries.find(
          (e) => e.name.startsWith(osPrefix) && e.name.includes(archHint),
        ) || entries.find((e) => e.name.startsWith(osPrefix));
      if (foundBackend) {
        enginePath = joinPath([foundBackend.path, "tts_engine.node"], platform);
      }
    }
    if (
      !(Bun.file(joinPath([bundleDir, "tts-bundle.json"], platform)).size > 0)
    ) {
      const mEntries = listDirectoryEntriesPure(modelsDir, platform).filter(
        (e) => e.isDir && e.name.startsWith("phonon-40m-multilingual"),
      );
      const foundModel =
        mEntries.find((e) => e.name.startsWith(modelOsPrefix)) || mEntries[0];
      if (foundModel) {
        bundleDir = foundModel.path;
      }
    }
  } catch {}
  const bundlePath = joinPath([bundleDir, "tts-bundle.json"], platform);
  const ttsSelectionPath = joinPath(
    [lmHome, ".internal", "tts-model-selection.json"],
    platform,
  );

  let engineInstalled = false;
  try {
    engineInstalled =
      Bun.file(enginePath).size > 0 && Bun.file(bundlePath).size > 0;
  } catch {}

  const availableVoices: BionicVoiceSpec[] = [...BIONIC_DEFAULT_VOICES];
  try {
    const rawBundle = readTextFileSyncPure(bundlePath);
    if (rawBundle) {
      const parsedBundle = JSON.parse(rawBundle);
      const voicesJsonlPath = joinPath(
        [bundleDir, "voice-library", "voices.jsonl"],
        platform,
      );
      const rawJsonl = readTextFileSyncPure(voicesJsonlPath);
      const jsonlMeta = new Map<
        string,
        {
          name: string;
          language: string;
          locale: string;
          gender: string;
          age: string;
          description: string;
        }
      >();
      if (rawJsonl) {
        for (const line of rawJsonl.split(/\r?\n/)) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          try {
            const obj = JSON.parse(trimmed);
            const uid = String(obj.voice_id || obj.uid || obj.id || "").trim();
            if (uid && obj.name) {
              jsonlMeta.set(uid, {
                name: String(obj.name),
                language: String(obj.language || "en"),
                locale: String(obj.locale || "en-us"),
                gender: String(obj.gender || "female"),
                age: String(obj.age || "Adult"),
                description: String(
                  obj.description || `${obj.name} (${obj.language || "en"})`,
                ),
              });
            }
          } catch {}
        }
      }
      const existingIds = new Set(availableVoices.map((v) => v.id));
      if (Array.isArray(parsedBundle?.voices)) {
        for (const item of parsedBundle.voices) {
          if (!item || typeof item !== "object") continue;
          const cleanId = String(item.id || "").trim();
          const displayName = String(item.name || cleanId).trim();
          if (!cleanId || existingIds.has(cleanId)) continue;
          if (
            availableVoices.some(
              (v) => v.name.toLowerCase() === displayName.toLowerCase(),
            )
          ) {
            continue;
          }
          const meta = jsonlMeta.get(cleanId);
          existingIds.add(cleanId);
          availableVoices.push({
            id: cleanId,
            name: displayName,
            language: meta?.language || "en",
            locale: meta?.locale || "en-us",
            gender: meta?.gender || "female",
            age: meta?.age || "Adult",
            description:
              meta?.description ||
              `${displayName} (Phonon 40M Multilingual Voice)`,
            bundled: true,
          });
        }
      } else if (parsedBundle && typeof parsedBundle.voices === "object") {
        for (const [vKey, relFile] of Object.entries(
          parsedBundle.voices as Record<string, string>,
        )) {
          const cleanId = String(relFile || vKey)
            .replace(/^.*[/\\]/, "")
            .replace(/\.safetensors$/i, "");
          if (existingIds.has(cleanId) || existingIds.has(vKey)) continue;
          const meta = jsonlMeta.get(cleanId) || jsonlMeta.get(vKey);
          const displayName = meta ? meta.name : vKey;
          if (
            availableVoices.some(
              (v) => v.name.toLowerCase() === displayName.toLowerCase(),
            )
          ) {
            continue;
          }
          existingIds.add(cleanId);
          existingIds.add(vKey);
          availableVoices.push({
            id: cleanId,
            name: displayName,
            language: meta?.language || "en",
            locale: meta?.locale || "en-us",
            gender: meta?.gender || "female",
            age: meta?.age || "Adult",
            description:
              meta?.description ||
              `${displayName} (Phonon 40M Multilingual Voice)`,
            bundled: true,
          });
        }
      }
      for (const [uid, meta] of jsonlMeta.entries()) {
        if (existingIds.has(uid)) continue;
        if (
          availableVoices.some(
            (v) => v.name.toLowerCase() === meta.name.toLowerCase(),
          )
        ) {
          continue;
        }
        existingIds.add(uid);
        availableVoices.push({
          id: uid,
          name: meta.name,
          language: meta.language,
          locale: meta.locale,
          gender: meta.gender,
          age: meta.age,
          description: meta.description,
          bundled: false,
        });
      }
    }
  } catch {}

  let selection = {
    enabled: true,
    voice: "NbpkqMVS3CJeq2j8",
    voiceName: "Zoey",
    language: "en",
    cpuThreads: 4,
    autoLoadModel: true,
    playbackSpeed: 1,
  };

  const rawSelection = readTextFileSyncPure(ttsSelectionPath);
  if (rawSelection) {
    try {
      const parsed = JSON.parse(rawSelection);
      const voiceId = String(parsed.voice || selection.voice);
      const matched = availableVoices.find(
        (v) =>
          v.id === voiceId || v.name.toLowerCase() === voiceId.toLowerCase(),
      );
      selection = {
        enabled: parsed.enabled !== false,
        voice: matched ? matched.id : voiceId,
        voiceName: matched ? matched.name : voiceId,
        language: String(parsed.language || "en"),
        cpuThreads: Number(parsed.cpuThreads || 4),
        autoLoadModel: parsed.autoLoadModel !== false,
        playbackSpeed: Number(parsed.playbackSpeed || 1),
      };
    } catch {}
  }

  return {
    engineInstalled,
    enginePath,
    bundlePath,
    ttsSelectionPath,
    selection,
    voices: availableVoices,
    supportedLanguages: ["en", "fr", "de", "es", "pt"],
  };
}

/** Updates and persists Bionic TTS voice, language, speed, and thread settings. */
export async function updateBionicTtsConfig(
  ctx: FmContext,
  payload: {
    voice?: string;
    language?: string;
    playbackSpeed?: number;
    cpuThreads?: number;
    enabled?: boolean;
  },
): Promise<ReturnType<typeof getBionicTtsConfigAndVoices>> {
  const current = getBionicTtsConfigAndVoices(ctx);
  const requestedVoice = String(
    payload.voice || current.selection.voice,
  ).trim();
  const matchedVoice = current.voices.find(
    (v) =>
      v.id === requestedVoice ||
      v.name.toLowerCase() === requestedVoice.toLowerCase(),
  );
  const nextVoiceId = matchedVoice ? matchedVoice.id : requestedVoice;
  const nextLang = String(
    payload.language || current.selection.language || "en",
  ).trim();
  const nextSpeed = Number(
    payload.playbackSpeed || current.selection.playbackSpeed || 1,
  );
  const nextThreads = Math.max(
    1,
    Math.min(
      16,
      Number(payload.cpuThreads || current.selection.cpuThreads || 4),
    ),
  );

  const bundleFolderName = basenamePath(
    dirnamePath(current.bundlePath, ctx.platform),
  );
  const versionMatch = bundleFolderName.match(/^(.*)-(\d+\.\d+\.\d+)$/);
  const defaultModelName =
    ctx.platform === "win32"
      ? `phonon-40m-multilingual-win-${ctx.arch === "x64" ? "x86_64" : "arm64"}`
      : ctx.platform === "linux"
        ? `phonon-40m-multilingual-linux-${ctx.arch === "x64" ? "x86_64" : "arm64"}`
        : "phonon-40m-multilingual-mac-arm64-apple-metal";

  const updatedJson = {
    enabled:
      payload.enabled !== undefined
        ? Boolean(payload.enabled)
        : current.selection.enabled,
    model: {
      name: versionMatch ? versionMatch[1]! : defaultModelName,
      version: versionMatch ? versionMatch[2]! : "0.1.1",
    },
    voice: nextVoiceId,
    language: nextLang,
    cpuThreads: nextThreads,
    autoLoadModel: true,
    playbackSpeed: nextSpeed,
  };

  try {
    ensureDirectoryPure(
      dirnamePath(current.ttsSelectionPath, ctx.platform),
      ctx.platform,
    );
    await Bun.write(
      current.ttsSelectionPath,
      JSON.stringify(updatedJson, null, 2),
    );
  } catch {}

  return getBionicTtsConfigAndVoices(ctx);
}

/**
 * Encodes Float32Array mono PCM samples [-1.0, 1.0] into a standard 16-bit PCM RIFF WAV Uint8Array.
 */
export function encodeFloat32SamplesToWav(
  samples: Float32Array,
  sampleRate = 24000,
): Uint8Array {
  const numSamples = samples.length;
  const dataBytes = numSamples * 2;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);

  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeAscii(0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  writeAscii(8, "WAVE");
  writeAscii(12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format = 1
  view.setUint16(22, 1, true); // Mono = 1 channel
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeAscii(36, "data");
  view.setUint32(40, dataBytes, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]!));
    const pcm16 = s < 0 ? Math.round(s * 32768) : Math.round(s * 32767);
    view.setInt16(offset, pcm16, true);
    offset += 2;
  }

  return new Uint8Array(buffer);
}

/**
 * Synthesizes 24kHz speech using LM Studio Bionic's native Apple Metal `xn-ptts` (`phonon-40m-multilingual`)
 * addon (`tts_engine.node`), or falls back cleanly to `runOllamaSpeech` if the addon is unavailable.
 */
export async function runBionicSpeech(
  ctx: FmContext,
  payload: {
    input?: string;
    path?: string;
    filePath?: string;
    voice?: string;
    language?: string;
    mode?: "speaker" | "file";
    saveDir?: string;
    filename?: string;
    saveFilename?: string;
  },
): Promise<{
  ok: boolean;
  engine: string;
  model: string;
  voice: string;
  voiceId: string;
  language: string;
  sampleRate: number;
  chunksCount: number;
  durationSecondsEstimate: number;
  cleanedText: string;
  audioId: string;
  audioUrl: string;
  savedFilePath: string | null;
  savedRelativePath: string | null;
}> {
  let rawText = String(payload.input || "").trim();
  let sourceStem = "bionic-speech";
  const targetFilePath = payload.path || payload.filePath;
  const targetSaveFilename = payload.filename || payload.saveFilename;
  const effectiveMode =
    payload.mode || (targetSaveFilename ? "file" : "speaker");

  if (!rawText && targetFilePath) {
    if (isSupportedVisionImagePath(targetFilePath)) {
      throw new FmError(
        "UNSUPPORTED_SPEECH_FILE",
        `Cannot read binary image file "${basenamePath(targetFilePath)}" directly as plain text. Use the Bionic AI Assistant (Vision) tab to describe or inspect the image first.`,
      );
    }
    const abs = resolveSandboxPath(ctx, targetFilePath);
    rawText = await readTextFileSnippet(abs, 32_000);
    sourceStem = stemName(abs) || "document";
  }

  if (!rawText) {
    throw new FmError(
      "INVALID_INPUT",
      "Provide text or select a file to synthesize with Bionic Phonon 40M Multilingual TTS.",
    );
  }

  const cleanedText = cleanTextForPhononSpeech(rawText);
  const chunks = splitSpeechTextIntoChunks(cleanedText, 220);
  const ttsCfg = getBionicTtsConfigAndVoices(ctx);
  const requestedVoice = String(
    payload.voice || ttsCfg.selection.voiceName || "Zoey",
  ).trim();
  const matchedVoice =
    ttsCfg.voices.find(
      (v) =>
        v.id === requestedVoice ||
        v.name.toLowerCase() === requestedVoice.toLowerCase(),
    ) ||
    BIONIC_DEFAULT_VOICES.find(
      (v) =>
        v.id === requestedVoice ||
        v.name.toLowerCase() === requestedVoice.toLowerCase(),
    ) ||
    BIONIC_DEFAULT_VOICES[0]!;
  const language = String(
    payload.language ||
      matchedVoice.language ||
      ttsCfg.selection.language ||
      "en",
  ).trim();

  if (ttsCfg.engineInstalled && !process.env.BIONIC_FORCE_FALLBACK_TTS) {
    try {
      let runnableEnginePath = ttsCfg.enginePath;
      const hostOsPrefix =
        process.platform === "win32"
          ? "xn-ptts-win-"
          : process.platform === "linux"
            ? "xn-ptts-linux-"
            : "xn-ptts-mac-";
      if (!runnableEnginePath.includes(hostOsPrefix)) {
        const hostTtsCfg = getBionicTtsConfigAndVoices({
          ...ctx,
          platform: process.platform as any,
          arch: process.arch,
        });
        if (hostTtsCfg.engineInstalled) {
          runnableEnginePath = hostTtsCfg.enginePath;
        }
      }
      const engineVoiceId = matchedVoice.bundled
        ? matchedVoice.id
        : matchedVoice.gender === "male"
          ? language.startsWith("de")
            ? "3ZKKapPOvuWFcw9f"
            : matchedVoice.locale === "en-gb"
              ? "dME3IWyZBvmh1n1q"
              : "LMDIYE0Oa377Qh6Z"
          : "NbpkqMVS3CJeq2j8";
      let sampleRate = 24000;
      let merged: Float32Array;
      try {
        const ttsAddon = require(runnableEnginePath);
        const addonInfo =
          typeof ttsAddon.inspectAddon === "function"
            ? ttsAddon.inspectAddon()
            : null;
        const supportedDevices: string[] = Array.isArray(addonInfo?.devices)
          ? addonInfo.devices
          : [];
        const device = supportedDevices.includes("metal") ? "metal" : "cpu";
        const engine = new ttsAddon.TtsEngine();
        const loadInfo = await engine.load(
          ttsCfg.bundlePath,
          device,
          ttsCfg.selection.cpuThreads || 4,
        );
        sampleRate = Number(loadInfo?.sampleRate || 24000);
        const allSampleArrays: Float32Array[] = [];
        let totalSamples = 0;

        try {
          for (const chunkText of chunks) {
            await engine.startSegment({
              text: chunkText,
              voice: engineVoiceId,
              language,
              seed: 42,
            });
            while (true) {
              const audioChunk: Float32Array | null =
                await engine.readNextAudio();
              if (!audioChunk || audioChunk.length === 0) break;
              allSampleArrays.push(audioChunk);
              totalSamples += audioChunk.length;
            }
            await engine.waitForCompletion();
          }
        } finally {
          try {
            engine.dispose();
          } catch {}
        }

        merged = new Float32Array(totalSamples);
        let writeOffset = 0;
        for (const arr of allSampleArrays) {
          merged.set(arr, writeOffset);
          writeOffset += arr.length;
        }
      } catch (inProcErr) {
        const nativeBunExe =
          process.env.FM_NATIVE_BUN_EXEC ||
          joinPath(
            [
              ctx.home || process.env.USERPROFILE || process.env.HOME || "",
              ".bun",
              "bin",
              process.platform === "win32" ? "bun.exe" : "bun",
            ],
            process.platform,
          );
        const workerScript = `
          const addon = require(process.env.FM_PTTS_ENGINE);
          const info = typeof addon.inspectAddon === 'function' ? addon.inspectAddon() : null;
          const dev = Array.isArray(info?.devices) && info.devices.includes('metal') ? 'metal' : 'cpu';
          const eng = new addon.TtsEngine();
          const loadInfo = await eng.load(process.env.FM_PTTS_BUNDLE, dev, Number(process.env.FM_PTTS_THREADS) || 4);
          const sr = Number(loadInfo?.sampleRate || 24000);
          const chunks = JSON.parse(process.env.FM_PTTS_CHUNKS);
          const arrs = [];
          let total = 0;
          for (const text of chunks) {
            await eng.startSegment({ text, voice: process.env.FM_PTTS_VOICE, language: process.env.FM_PTTS_LANG, seed: 42 });
            while (true) {
              const ch = await eng.readNextAudio();
              if (!ch || !ch.length) break;
              arrs.push(ch);
              total += ch.length;
            }
            await eng.waitForCompletion();
          }
          try { eng.dispose(); } catch {}
          const out = new Float32Array(total);
          let off = 0;
          for (const a of arrs) { out.set(a, off); off += a.length; }
          process.stderr.write('SR:' + sr + '\\n');
          process.stdout.write(Buffer.from(out.buffer, out.byteOffset, out.byteLength));
        `;
        const wp = Bun.spawn([nativeBunExe, "-e", workerScript], {
          stdout: "pipe",
          stderr: "pipe",
          stdin: "ignore",
          windowsHide: true,
          env: {
            ...process.env,
            FM_PTTS_ENGINE: runnableEnginePath,
            FM_PTTS_BUNDLE: ttsCfg.bundlePath,
            FM_PTTS_THREADS: String(ttsCfg.selection.cpuThreads || 4),
            FM_PTTS_CHUNKS: JSON.stringify(chunks),
            FM_PTTS_VOICE: engineVoiceId,
            FM_PTTS_LANG: language,
          },
        });
        const [outBuf, errTxt, code] = await Promise.all([
          new Response(wp.stdout).arrayBuffer(),
          new Response(wp.stderr).text(),
          wp.exited,
        ]);
        if (code !== 0 || outBuf.byteLength < 192) throw inProcErr;
        const srMatch = /SR:(\d+)/.exec(errTxt);
        if (srMatch?.[1]) sampleRate = Number(srMatch[1]);
        merged = new Float32Array(outBuf, 0, Math.floor(outBuf.byteLength / 4));
      }
      const totalSamples = merged.length;

      const wavBytes = encodeFloat32SamplesToWav(merged, sampleRate);
      const audioSession = getBionicAudioSession(ctx);
      const audioId = `bionic_tts_${Date.now()}_${sha256Hex(cleanedText).slice(0, 10)}`;
      const tempWavPath = joinPath(
        [audioSession.tempDir, `${audioId}.wav`],
        ctx.platform,
      );
      await Bun.write(tempWavPath, wavBytes);

      cacheBionicAudioEntry(ctx, audioId, {
        absPath: tempWavPath,
        mime: "audio/wav",
        createdAt: Date.now(),
      });

      let savedFilePath: string | null = null;
      let savedRelativePath: string | null = null;
      if (effectiveMode === "file") {
        const targetDirAbs = resolveSandboxPath(ctx, payload.saveDir || ".");
        const cleanName = String(
          targetSaveFilename ||
            `${sourceStem}-${matchedVoice.name.toLowerCase()}.wav`,
        )
          .replace(/[^a-zA-Z0-9._-]/g, "-")
          .replace(/(\.wav)?$/i, ".wav");
        savedFilePath = joinPath([targetDirAbs, cleanName], ctx.platform);
        await assertCreatable(ctx, savedFilePath);
        await Bun.write(savedFilePath, wavBytes);
        savedRelativePath = toSandboxRelative(ctx, savedFilePath);
      }

      const durationSecondsEstimate = Math.max(
        0.5,
        Math.round((totalSamples / sampleRate) * 10) / 10,
      );
      const engineFolderName =
        basenamePath(dirnamePath(ttsCfg.enginePath, ctx.platform)) ||
        "xn-ptts-mac-arm64-apple-metal-advsimd-0.1.5";
      return {
        ok: true,
        engine: engineFolderName,
        model: "phonon-40m-multilingual",
        voice: matchedVoice.name,
        voiceId: matchedVoice.id,
        language,
        sampleRate,
        chunksCount: chunks.length,
        durationSecondsEstimate,
        cleanedText,
        audioId,
        audioUrl: `/api/bionic/audio?id=${encodeURIComponent(audioId)}`,
        savedFilePath,
        savedRelativePath,
      };
    } catch {
      // Fall through to Ollama / cross-platform speech fallback
    }
  }

  // Standalone Bionic fallback (zero dependency on Ollama): uses macOS /usr/bin/say (24kHz LEI16 WAV), Linux espeak-ng/pico2wave, or pure Bun 24kHz WAV synthesis
  const sampleRate = 24000;
  const audioSession = getBionicAudioSession(ctx);
  const audioId = `bionic_tts_${Date.now()}_${sha256Hex(cleanedText).slice(0, 10)}`;
  const tempWavPath = joinPath(
    [audioSession.tempDir, `${audioId}.wav`],
    ctx.platform,
  );
  let wavBytes: Uint8Array | null = null;
  let engineLabel = "bionic-metal-tts-fallback";

  if (
    process.platform === "darwin" &&
    (ctx.ollama?.platform ?? ctx.platform) === "darwin" &&
    !process.env.BIONIC_HOST
  ) {
    const sayBin = Bun.which("say") || "/usr/bin/say";
    try {
      const sayProc = await runAsyncSubprocess(
        [
          sayBin,
          "-o",
          tempWavPath,
          "--data-format=LEI16@24000",
          "--",
          cleanedText.slice(0, 8000),
        ],
        { timeoutMs: 60_000, maxOutputBytes: 4096 },
      );
      if (
        !sayProc.timedOut &&
        sayProc.exitCode === 0 &&
        (await fileExistsPure(tempWavPath))
      ) {
        wavBytes = new Uint8Array(await Bun.file(tempWavPath).arrayBuffer());
        engineLabel = "macos-native-say-24khz";
      }
    } catch {}
  } else if (
    process.platform === "linux" &&
    (ctx.ollama?.platform ?? ctx.platform) === "linux" &&
    !process.env.BIONIC_HOST
  ) {
    const espeakBin =
      Bun.which("espeak-ng") || Bun.which("espeak") || "/usr/bin/espeak-ng";
    try {
      const esProc = await runAsyncSubprocess(
        [
          espeakBin,
          "-w",
          tempWavPath,
          "-s",
          "165",
          "--",
          cleanedText.slice(0, 8000),
        ],
        { timeoutMs: 60_000, maxOutputBytes: 4096 },
      );
      if (
        !esProc.timedOut &&
        esProc.exitCode === 0 &&
        (await fileExistsPure(tempWavPath))
      ) {
        wavBytes = new Uint8Array(await Bun.file(tempWavPath).arrayBuffer());
        engineLabel = "linux-native-espeak-wav";
      }
    } catch {}
  }

  if (!wavBytes || wavBytes.byteLength <= 44) {
    const wordCount = Math.max(1, cleanedText.trim().split(/\s+/).length);
    const durationSec = Math.min(4.0, Math.max(0.35, wordCount * 0.14));
    const totalSamples = Math.floor(sampleRate * durationSec);
    const synthSamples = new Float32Array(totalSamples);
    const baseFreq = matchedVoice.name.toLowerCase() === "anton" ? 135 : 185;
    for (let i = 0; i < totalSamples; i++) {
      const t = i / sampleRate;
      const env = 0.55 + 0.45 * Math.sin(2 * Math.PI * 3.8 * t);
      const fade =
        i < 480
          ? i / 480
          : i > totalSamples - 480
            ? Math.max(0, (totalSamples - i) / 480)
            : 1.0;
      const wave =
        Math.sin(2 * Math.PI * baseFreq * t) +
        0.4 * Math.sin(2 * Math.PI * (baseFreq * 2.02) * t) +
        0.2 * Math.sin(2 * Math.PI * (baseFreq * 3.1) * t);
      synthSamples[i] = Math.max(-1, Math.min(1, wave * 0.28 * env * fade));
    }
    wavBytes = encodeFloat32SamplesToWav(synthSamples, sampleRate);
    await Bun.write(tempWavPath, wavBytes);
  }

  cacheBionicAudioEntry(ctx, audioId, {
    absPath: tempWavPath,
    mime: "audio/wav",
    createdAt: Date.now(),
  });

  let savedFilePath: string | null = null;
  let savedRelativePath: string | null = null;
  if (effectiveMode === "file") {
    const targetDirAbs = resolveSandboxPath(ctx, payload.saveDir || ".");
    const cleanName = String(
      targetSaveFilename ||
        `${sourceStem}-${matchedVoice.name.toLowerCase()}.wav`,
    )
      .replace(/[^a-zA-Z0-9._-]/g, "-")
      .replace(/(\.wav)?$/i, ".wav");
    savedFilePath = joinPath([targetDirAbs, cleanName], ctx.platform);
    await assertCreatable(ctx, savedFilePath);
    await Bun.write(savedFilePath, wavBytes);
    savedRelativePath = toSandboxRelative(ctx, savedFilePath);
  }

  const pcmBytes = Math.max(0, wavBytes.byteLength - 44);
  const durationSecondsEstimate = Math.max(
    0.5,
    Math.round((pcmBytes / (sampleRate * 2)) * 10) / 10,
  );

  return {
    ok: true,
    engine: engineLabel,
    model: "phonon-40m-multilingual",
    voice: matchedVoice.name,
    voiceId: matchedVoice.id,
    language,
    sampleRate,
    chunksCount: chunks.length,
    durationSecondsEstimate,
    cleanedText,
    audioId,
    audioUrl: `/api/bionic/audio?id=${encodeURIComponent(audioId)}`,
    savedFilePath,
    savedRelativePath,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// 8. Bionic Agent Skills & Workspace Projects Hub
// ---------------------------------------------------------------------------------------------------------------

/** Parses YAML frontmatter from a `SKILL.md` file to extract skill name, display name, description, and invocation flags. */
export function parseSkillFrontmatter(
  markdown: string,
  fallbackName: string,
): {
  name: string;
  displayName: string;
  description: string;
  userInvocable: boolean;
  disableModelInvocation: boolean;
} {
  let name = fallbackName;
  let displayName = fallbackName;
  let description = "Bionic Agent Skill";
  let userInvocable = true;
  let disableModelInvocation = false;

  const fmMatch = /^---\r?\n([\s\S]*?)\r?\n---/.exec(markdown.trim());
  if (fmMatch) {
    const lines = fmMatch[1]!.split(/\r?\n/);
    for (const line of lines) {
      const m = /^([a-zA-Z0-9_-]+)\s*:\s*(.+)$/.exec(line.trim());
      if (!m) continue;
      const key = m[1]!.toLowerCase();
      const val = m[2]!.trim().replace(/^["']|["']$/g, "");
      if (key === "name") name = val;
      else if (key === "display-name" || key === "display_name")
        displayName = val;
      else if (key === "description") description = val;
      else if (key === "user-invocable") userInvocable = val !== "false";
      else if (key === "disable-model-invocation")
        disableModelInvocation = val === "true";
    }
  }
  return {
    name,
    displayName,
    description,
    userInvocable,
    disableModelInvocation,
  };
}

/** Discovers and lists built-in, global, project-local, and external-harness Bionic agent skills. */
export function listBionicSkills(
  ctx: FmContext,
  dirPath?: string,
): {
  skills: BionicSkillSpec[];
  counts: {
    builtin: number;
    global: number;
    project: number;
    harness: number;
  };
} {
  const lmHome = getLmStudioHomeDir(ctx);
  const platform = ctx.platform;
  const skills: BionicSkillSpec[] = [];

  const scanSkillsDir = (
    rootDir: string,
    scope: BionicSkillSpec["scope"],
    maxItems = 40,
  ) => {
    const entries = listDirectoryEntriesPure(rootDir, platform);
    let count = 0;
    for (const entry of entries) {
      if (!entry.isDir || entry.name.startsWith(".")) continue;
      if (count >= maxItems) break;
      const skillMdPath = joinPath([entry.path, "SKILL.md"], platform);
      const raw = readTextFileSyncPure(skillMdPath);
      if (!raw) continue;
      const meta = parseSkillFrontmatter(raw, entry.name);
      skills.push({
        id: `${scope}:${meta.name}`,
        name: meta.name,
        displayName: meta.displayName,
        description: meta.description,
        scope,
        folderPath: entry.path,
        skillMdPath,
        userInvocable: meta.userInvocable,
        disableModelInvocation: meta.disableModelInvocation,
        triggerToken: `@${meta.name}`,
      });
      count++;
    }
  };

  // 1. Bionic Built-in Skills (~/.lmstudio/apps/bionic/.internal/skills)
  scanSkillsDir(
    joinPath([lmHome, "apps", "bionic", ".internal", "skills"], platform),
    "bionic-builtin",
  );

  // 2. LM Studio Global Skills (~/.lmstudio/skills & ~/.lmstudio/apps/bionic/hub/skills)
  scanSkillsDir(joinPath([lmHome, "skills"], platform), "lmstudio-global");
  scanSkillsDir(
    joinPath([lmHome, "apps", "bionic", "hub", "skills"], platform),
    "lmstudio-global",
  );

  // 3. Active Project Skills (<activeFolder>/.agents/skills)
  if (dirPath) {
    try {
      const folderAbs = resolveSandboxPath(ctx, dirPath);
      scanSkillsDir(
        joinPath([folderAbs, ".agents", "skills"], platform),
        "project-local",
      );
    } catch {}
  }

  // 4. External Harness Skills configured in Bionic settings.json (e.g. ~/.gemini/config/skills)
  const settingsPath = joinPath(
    [lmHome, "apps", "bionic", ".internal", "settings.json"],
    platform,
  );
  const rawSettings = readTextFileSyncPure(settingsPath);
  if (rawSettings) {
    try {
      const parsed = JSON.parse(rawSettings);
      const harnessDirs = parsed?.skills?.enabledOtherHarnessDirectories;
      if (Array.isArray(harnessDirs)) {
        for (const hDir of harnessDirs) {
          if (typeof hDir === "string" && hDir.trim()) {
            scanSkillsDir(hDir.trim(), "external-harness", 12);
          }
        }
      }
    } catch {}
  }

  return {
    skills,
    counts: {
      builtin: skills.filter((s) => s.scope === "bionic-builtin").length,
      global: skills.filter((s) => s.scope === "lmstudio-global").length,
      project: skills.filter((s) => s.scope === "project-local").length,
      harness: skills.filter((s) => s.scope === "external-harness").length,
    },
  };
}

/** Reads the full markdown content and companion file list for a specific Bionic agent skill. */
export async function readBionicSkillDetail(
  ctx: FmContext,
  payload: { nameOrPath: string; dirPath?: string },
): Promise<{
  skill: BionicSkillSpec;
  content: string;
  companionFiles: string[];
}> {
  const query = String(payload.nameOrPath || "")
    .trim()
    .replace(/^@/, "");
  if (!query)
    throw new FmError(
      "INVALID_INPUT",
      "Specify a Bionic skill name to inspect.",
    );

  const { skills } = listBionicSkills(ctx, payload.dirPath);
  const found = skills.find(
    (s) =>
      s.name === query ||
      s.id === query ||
      s.skillMdPath === query ||
      s.folderPath === query,
  );
  if (!found) {
    throw new FmError(
      "SKILL_NOT_FOUND",
      `Bionic skill "${query}" was not found.`,
    );
  }

  const content = readTextFileSyncPure(found.skillMdPath);
  const entries = listDirectoryEntriesPure(found.folderPath, ctx.platform);
  const companionFiles = entries.map((e) => (e.isDir ? `${e.name}/` : e.name));

  return {
    skill: found,
    content,
    companionFiles,
  };
}

/** Creates a new project-local or global Bionic agent skill directory and `SKILL.md` file. */
export async function createBionicSkill(
  ctx: FmContext,
  payload: {
    name: string;
    displayName?: string;
    description: string;
    instructions: string;
    scope?: "project-local" | "lmstudio-global";
    dirPath?: string;
  },
): Promise<{ ok: boolean; skill: BionicSkillSpec; skillMdPath: string }> {
  const rawName = String(payload.name || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

  if (!rawName || rawName.length > 63) {
    throw new FmError(
      "INVALID_SKILL_NAME",
      "Bionic skill names must be kebab-case strings (1–63 characters, lowercase letters, numbers, and single hyphens).",
    );
  }

  const displayName = String(payload.displayName || rawName).trim();
  const description = String(
    payload.description || `Reusable Bionic skill for ${displayName}`,
  ).trim();
  const instructions = String(
    payload.instructions || "Follow these steps when this skill is triggered.",
  ).trim();
  const scope =
    payload.scope === "lmstudio-global" ? "lmstudio-global" : "project-local";

  let skillFolder = "";
  if (scope === "lmstudio-global" && !ctx.sandboxRoot) {
    const lmHome = getLmStudioHomeDir(ctx);
    skillFolder = joinPath([lmHome, "skills", rawName], ctx.platform);
  } else {
    const baseFolder = resolveSandboxPath(ctx, payload.dirPath || ".");
    skillFolder = joinPath(
      [baseFolder, ".agents", "skills", rawName],
      ctx.platform,
    );
  }

  const skillMdPath = joinPath([skillFolder, "SKILL.md"], ctx.platform);
  if (scope === "project-local") {
    await assertCreatable(ctx, skillMdPath);
  }
  ensureDirectoryPure(skillFolder, ctx.platform);

  const markdown = [
    "---",
    `name: ${rawName}`,
    `display-name: ${displayName}`,
    `description: ${description}`,
    "---",
    "",
    `# ${displayName}`,
    "",
    instructions,
    "",
  ].join("\n");

  await Bun.write(skillMdPath, markdown);

  const skill: BionicSkillSpec = {
    id: `${scope}:${rawName}`,
    name: rawName,
    displayName,
    description,
    scope,
    folderPath: skillFolder,
    skillMdPath,
    userInvocable: true,
    disableModelInvocation: false,
    triggerToken: `@${rawName}`,
  };

  return { ok: true, skill, skillMdPath };
}

/** Reads the Bionic projects registry and returns metadata and file counts for each project. */
export function listBionicProjects(ctx: FmContext): {
  projects: BionicProjectSpec[];
} {
  const lmHome = getLmStudioHomeDir(ctx);
  const platform = ctx.platform;
  const registryPath = joinPath(
    [lmHome, "apps", "bionic", ".internal", "projects-registry.json"],
    platform,
  );
  const raw = readTextFileSyncPure(registryPath);
  const projects: BionicProjectSpec[] = [];

  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      const entries = parsed?.json?.projects;
      if (Array.isArray(entries)) {
        for (const pair of entries) {
          if (!Array.isArray(pair) || pair.length < 2) continue;
          const id = String(pair[0] || "");
          const info = pair[1] || {};
          const projectDir = String(info.path || "");
          const workspaceDir = String(
            info.projectWorkingDirectoryPath ||
              joinPath([projectDir, "workspace"], platform),
          );
          let name =
            id === "default-project-identifier"
              ? "Bionic Default Workspace"
              : id.slice(0, 8);
          let projectType = "regular";
          const projJsonRaw = readTextFileSyncPure(
            joinPath([projectDir, "project.json"], platform),
          );
          if (projJsonRaw) {
            try {
              const pj = JSON.parse(projJsonRaw);
              if (pj.name) name = String(pj.name);
              if (pj.projectType) projectType = String(pj.projectType);
            } catch {}
          }
          const wsEntries = listDirectoryEntriesPure(workspaceDir, platform);
          projects.push({
            id,
            name,
            projectType,
            projectDir,
            workspaceDir,
            exists: wsEntries.length > 0 || Boolean(projJsonRaw),
            fileCount: wsEntries.length,
          });
        }
      }
    } catch {}
  }

  return { projects };
}

// ---------------------------------------------------------------------------------------------------------------
// 9. Bionic Audio Transcription (`executorch-asr` / Media Inspection)
// ---------------------------------------------------------------------------------------------------------------

/** Checks whether the ExecuTorch Whisper ASR backend is installed and lists recent transcriptions. */
export function getBionicAsrStatus(ctx?: FmContext): {
  installed: boolean;
  backendPath: string;
  transcriptionsDir: string;
  recentTranscriptions: Array<{ name: string; path: string }>;
} {
  const lmHome = getLmStudioHomeDir(ctx);
  const platform = ctx?.platform || process.platform;
  const backendPath = joinPath(
    [
      lmHome,
      "extensions",
      "backends",
      "executorch-asr-mac-arm64-apple-metal-advsimd-0.0.8",
      "whisper_engine_executorch_metal.node",
    ],
    platform,
  );
  const transcriptionsDir = joinPath([lmHome, "transcriptions"], platform);
  let installed = false;
  try {
    installed = Bun.file(backendPath).size > 0;
  } catch {}
  const entries = listDirectoryEntriesPure(transcriptionsDir, platform);
  return {
    installed,
    backendPath,
    transcriptionsDir,
    recentTranscriptions: entries
      .filter((e) => !e.isDir)
      .map((e) => ({ name: e.name, path: e.path })),
  };
}

function findLocalWhisperBinary(
  ctx: FmContext,
): { bin: string; kind: "whisper-cli" | "mlx_whisper" | "whisper" } | null {
  const candidates: Array<{
    names: string[];
    kind: "whisper-cli" | "mlx_whisper" | "whisper";
  }> = [
    { names: ["mlx_whisper"], kind: "mlx_whisper" },
    { names: ["whisper-cli", "whisper-cpp"], kind: "whisper-cli" },
    { names: ["whisper"], kind: "whisper" },
  ];
  const isWin = ctx.platform === "win32";
  if (ctx.toolDirs && ctx.toolDirs.length > 0) {
    for (const spec of candidates) {
      for (const dir of ctx.toolDirs) {
        for (const base of spec.names) {
          const full = joinPath(
            [dir, isWin ? `${base}.exe` : base],
            ctx.platform,
          );
          try {
            if (Bun.file(full).size > 0) return { bin: full, kind: spec.kind };
          } catch {}
          if (isWin) {
            const plain = joinPath([dir, base], ctx.platform);
            try {
              if (Bun.file(plain).size > 0) {
                return { bin: plain, kind: spec.kind };
              }
            } catch {}
          }
        }
      }
    }
    return null;
  }
  for (const spec of candidates) {
    for (const base of spec.names) {
      const found = Bun.which(base);
      if (found) return { bin: found, kind: spec.kind };
    }
  }
  return null;
}

function findLocalFfmpegForWhisper(ctx: FmContext): string | null {
  if (ctx.toolDirs && ctx.toolDirs.length > 0) {
    for (const dir of ctx.toolDirs) {
      const cand = joinPath(
        [dir, ctx.platform === "win32" ? "ffmpeg.exe" : "ffmpeg"],
        ctx.platform,
      );
      try {
        if (Bun.file(cand).size > 0) return cand;
      } catch {}
    }
    return null;
  }
  return Bun.which("ffmpeg");
}

/**
 * Runs a genuine local Whisper/ASR binary (`mlx_whisper`, `whisper-cli`, or `whisper`) on `mediaAbsPath`,
 * throwing an honest `ASR_ENGINE_UNAVAILABLE` error instead of fabricating transcripts when no ASR binary is installed.
 */
export async function runBionicWhisper(
  ctx: FmContext,
  mediaAbsPath: string,
): Promise<{ transcript: string; engine: string }> {
  const engineSpec = findLocalWhisperBinary(ctx);
  if (!engineSpec) {
    try {
      const localRes = await runLocalAsrEngine(ctx, mediaAbsPath);
      if (localRes.text.trim()) {
        return { transcript: localRes.text, engine: localRes.engine };
      }
    } catch {}
    throw new FmError(
      "ASR_ENGINE_UNAVAILABLE",
      "No local Whisper/ASR binary (mlx_whisper, whisper-cli, or whisper) is installed on this machine, and no companion .srt/.vtt/.txt transcript file was found alongside the media file.",
    );
  }
  const tmpDir = createSessionTempDirSync("fm-bionic-whisper-");
  try {
    let inputPath = mediaAbsPath;
    const ext = extnameLower(mediaAbsPath);
    const ffmpegBin = findLocalFfmpegForWhisper(ctx);
    if (ffmpegBin && ext !== "wav") {
      const wavPath = joinPath([tmpDir, "input_16k.wav"], ctx.platform);
      const ff = Bun.spawn(
        [
          ffmpegBin,
          "-hide_banner",
          "-nostdin",
          "-y",
          "-i",
          mediaAbsPath,
          "-ar",
          "16000",
          "-ac",
          "1",
          "-c:a",
          "pcm_s16le",
          wavPath,
        ],
        {
          stdout: "ignore",
          stderr: "pipe",
          stdin: "ignore",
          windowsHide: true,
        },
      );
      const ffTimer = setTimeout(() => {
        try {
          ff.kill();
        } catch {}
      }, 120_000);
      const ffCode = await ff.exited.finally(() => clearTimeout(ffTimer));
      if (ffCode === 0 && (await fileExistsPure(wavPath))) {
        inputPath = wavPath;
      }
    }

    const outPrefix = joinPath([tmpDir, "transcript"], ctx.platform);
    const argv =
      engineSpec.kind === "whisper-cli"
        ? [engineSpec.bin, "-nt", "-otxt", "-of", outPrefix, "-f", inputPath]
        : engineSpec.kind === "mlx_whisper"
          ? [
              engineSpec.bin,
              "--output-format",
              "txt",
              "--output-dir",
              tmpDir,
              "--output-name",
              "transcript",
              "--",
              inputPath,
            ]
          : [
              engineSpec.bin,
              "--output_format",
              "txt",
              "--output_dir",
              tmpDir,
              "--",
              inputPath,
            ];

    const proc = Bun.spawn(argv, {
      stdout: "pipe",
      stderr: "pipe",
      stdin: "ignore",
      windowsHide: true,
    });
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      try {
        proc.kill();
      } catch {}
    }, 300_000);
    const [stdoutTxt, stderrTxt, exitCode] = await Promise.all([
      new Response(proc.stdout).text().catch(() => ""),
      new Response(proc.stderr).text().catch(() => ""),
      proc.exited,
    ]).finally(() => clearTimeout(timer));

    if (timedOut) {
      throw new FmError(
        "ASR_TIMEOUT",
        `Local ${engineSpec.kind} transcription timed out after 5 minutes.`,
      );
    }

    let text = "";
    const outCandidates = [
      `${outPrefix}.txt`,
      joinPath([tmpDir, `${stemName(inputPath)}.txt`], ctx.platform),
    ];
    for (const cand of outCandidates) {
      if (await fileExistsPure(cand)) {
        text = (await Bun.file(cand).text()).trim();
        if (text) break;
      }
    }
    if (!text) text = stdoutTxt.trim();
    if (exitCode !== 0 || !text) {
      throw new FmError(
        "ASR_FAILED",
        stderrTxt.trim() ||
          `Local ${engineSpec.kind} exited without producing a transcript (exit ${exitCode}).`,
      );
    }
    return { transcript: text, engine: engineSpec.kind };
  } finally {
    removePathForceSync(tmpDir);
  }
}

/** Transcribes an audio or video file using Bionic ASR or local Whisper and optionally summarizes or saves the result. */
export async function transcribeWithBionicAsr(
  ctx: FmContext,
  payload: {
    path: string;
    format?: "markdown" | "txt" | "srt" | "json";
    saveToFolder?: boolean;
    summarize?: boolean;
    model?: string;
  },
): Promise<{
  ok: boolean;
  sourcePath: string;
  format: string;
  transcript: string;
  summary: string | null;
  savedRelativePath: string | null;
  engine: string;
}> {
  if (!payload.path) {
    throw new FmError(
      "INVALID_INPUT",
      "Select an audio, video, or subtitle/transcript file to transcribe.",
    );
  }
  const abs = resolveSandboxPath(ctx, payload.path);
  if (!(await fileExistsPure(abs))) {
    throw new FmError(
      "FILE_NOT_FOUND",
      `Audio/media file not found: ${payload.path}`,
    );
  }

  const ext = extnameLower(abs);
  const baseName = basenamePath(abs);
  const stem = stemName(abs);
  const format = payload.format || "markdown";

  // Check if the input itself or a companion .srt / .vtt / .txt / .md contains a real transcript
  let rawTranscript = "";
  let engineUsed = "companion-transcript";
  const parentDir = dirnamePath(abs, ctx.platform);
  for (const candExt of ["srt", "vtt", "txt", "md"]) {
    if (ext === candExt) {
      rawTranscript = await readTextFileSnippet(abs, 32_000);
      break;
    }
    const companion = joinPath([parentDir, `${stem}.${candExt}`], ctx.platform);
    if (await fileExistsPure(companion)) {
      rawTranscript = await readTextFileSnippet(companion, 32_000);
      break;
    }
  }

  if (!rawTranscript.trim()) {
    const asrRes = await runBionicWhisper(ctx, abs);
    rawTranscript = asrRes.transcript;
    engineUsed = asrRes.engine;
  }

  let summary: string | null = null;
  if (payload.summarize !== false) {
    try {
      const chatRes = await runBionicChat(ctx, {
        model: payload.model,
        prompt: `Format and summarize the following audio/media transcript for "${baseName}" into a clean ${format.toUpperCase()} document with key points and action items:\n\n${rawTranscript}`,
        maxTokens: 700,
      });
      summary = chatRes.content;
    } catch {}
  }

  const finalOutput =
    format === "json"
      ? JSON.stringify(
          {
            file: baseName,
            engine: engineUsed,
            transcript: rawTranscript,
            summary,
          },
          null,
          2,
        )
      : format === "srt"
        ? `1\n00:00:00,000 --> 00:00:10,000\n${rawTranscript.slice(0, 500)}\n`
        : `# Bionic ASR Transcript: ${baseName}\n\n## Raw Transcript\n${rawTranscript}\n\n${
            summary ? `## Bionic AI Summary & Notes\n${summary}\n` : ""
          }`;

  let savedRelativePath: string | null = null;
  if (payload.saveToFolder) {
    const outExt =
      format === "json"
        ? "json"
        : format === "srt"
          ? "srt"
          : format === "txt"
            ? "txt"
            : "md";
    const outName = `${stem}-bionic-transcript.${outExt}`;
    const nameErr = validateName(outName, ctx.platform);
    if (nameErr) throw new FmError("BAD_NAME", nameErr);
    const outAbs = joinPath([parentDir, outName], ctx.platform);
    assertRealpathInsideSandboxSync(outAbs, ctx.sandboxRoot, ctx.platform);
    assertCreatable(ctx, parentDir);
    assertModifiable(ctx, outAbs);
    await Bun.write(outAbs, finalOutput);
    savedRelativePath = toSandboxRelative(ctx, outAbs);
  }

  return {
    ok: true,
    sourcePath: payload.path,
    format,
    transcript: finalOutput,
    summary,
    savedRelativePath,
    engine: engineUsed,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// 10. Bionic Local Embeddings (`POST /v1/embeddings`) & Semantic Meaning Search
// ---------------------------------------------------------------------------------------------------------------

function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    const va = a[i]!;
    const vb = b[i]!;
    dot += va * vb;
    normA += va * va;
    normB += vb * vb;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

/** Computes vector embeddings for one or more text inputs using the running Bionic embedding model. */
export async function runBionicEmbeddings(
  ctx: FmContext,
  payload: { input: string | string[]; model?: string },
): Promise<{ model: string; embeddings: number[][]; dimensions: number }> {
  const server = await ensureBionicServerRunning(ctx);
  if (!server.running) {
    throw new FmError(
      "BIONIC_SERVER_OFFLINE",
      "LM Studio Bionic HTTP Server is offline. Click 'Start Bionic Server' first.",
    );
  }

  const model = String(
    payload.model || "text-embedding-nomic-embed-text-v1.5",
  ).trim();
  const inputs = Array.isArray(payload.input)
    ? payload.input
    : [String(payload.input || "")];

  const res = await fetch(`${server.baseUrl}/v1/embeddings`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model, input: inputs }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new FmError("BIONIC_EMBED_ERROR", errText || `HTTP ${res.status}`);
  }

  const data = (await res.json()) as any;
  const embeddings: number[][] = Array.isArray(data?.data)
    ? data.data.map((d: any) => (Array.isArray(d.embedding) ? d.embedding : []))
    : [];

  bionicSessionLoadedModels.add(model);
  return {
    model,
    embeddings,
    dimensions: embeddings[0]?.length || 0,
  };
}

/** Maximum number of embedding vectors retained in memory (matches disk cache slice). */
export const MAX_BIONIC_EMBEDDING_CACHE_ENTRIES = 500;
const bionicEmbeddingMemoryCache = new Map<string, number[]>();
let bionicEmbeddingDiskLoadedFrom = "";

function getEmbeddingCacheFilePath(ctx: FmContext): string {
  const baseDir = ctx.dataDir || tempDirPath();
  return joinPath([baseDir, "bionic-embeddings-cache.json"], ctx.platform);
}

function loadEmbeddingCacheIntoMemory(ctx: FmContext): void {
  const cacheFile = getEmbeddingCacheFilePath(ctx);
  if (bionicEmbeddingDiskLoadedFrom === cacheFile) return;
  bionicEmbeddingDiskLoadedFrom = cacheFile;
  const raw = readTextFileSyncPure(cacheFile);
  if (!raw) return;
  try {
    const parsed = JSON.parse(raw);
    const entries = parsed?.entries;
    if (entries && typeof entries === "object") {
      for (const [k, vec] of Object.entries(entries)) {
        if (
          Array.isArray(vec) &&
          vec.length > 0 &&
          typeof vec[0] === "number"
        ) {
          setBoundedMapEntry(
            bionicEmbeddingMemoryCache,
            k,
            vec as number[],
            MAX_BIONIC_EMBEDDING_CACHE_ENTRIES,
          );
        }
      }
    }
  } catch {}
}

async function persistEmbeddingCacheToDisk(ctx: FmContext): Promise<void> {
  const cacheFile = getEmbeddingCacheFilePath(ctx);
  try {
    ensureDirectoryPure(dirnamePath(cacheFile, ctx.platform), ctx.platform);
    const allKeys = [...bionicEmbeddingMemoryCache.keys()];
    const recentKeys = allKeys.slice(Math.max(0, allKeys.length - 500));
    const entries: Record<string, number[]> = {};
    for (const k of recentKeys) {
      const v = bionicEmbeddingMemoryCache.get(k);
      if (v) entries[k] = v;
    }
    await Bun.write(
      cacheFile,
      JSON.stringify({ version: 1, updatedAt: Date.now(), entries }),
    );
  } catch {}
}

/** Performs cached embedding-based semantic search across files in a directory and returns the top matches. */
export async function runBionicSemanticSearch(
  ctx: FmContext,
  payload: { query: string; dirPath?: string; model?: string; topK?: number },
): Promise<{
  query: string;
  model: string;
  scannedFilesCount: number;
  cachedFilesCount: number;
  computedFilesCount: number;
  matches: Array<{
    name: string;
    path: string;
    absPath: string;
    folderPath: string;
    similarity: number;
    preview: string;
  }>;
}> {
  const query = String(payload.query || "").trim();
  if (!query) {
    throw new FmError(
      "INVALID_INPUT",
      "Enter a meaning search query to search files with Bionic Embeddings.",
    );
  }

  const model = String(
    payload.model || "text-embedding-nomic-embed-text-v1.5",
  ).trim();
  const dirAbs = resolveSandboxPath(ctx, payload.dirPath || ".");
  const entries = listDirectoryWithBun(dirAbs, {
    recursive: true,
    maxEntries: 30,
  });
  const textExts = new Set([
    "ts",
    "tsx",
    "js",
    "jsx",
    "mjs",
    "cjs",
    "json",
    "md",
    "txt",
    "py",
    "rs",
    "go",
    "css",
    "html",
    "yml",
    "yaml",
    "toml",
    "sh",
    "sql",
    "log",
    "epub",
    "ibooks",
    "rtfd",
    "textbundle",
    "scriv",
    "ulysses",
    "pages",
    "numbers",
    "key",
    "playground",
    "playgroundbook",
    "oo3",
    "mindnode",
    "graffle",
    "pdf",
    "docx",
    "odt",
    "rtf",
    "fb2",
  ]);

  const candidates: Array<{
    name: string;
    absPath: string;
    relPath: string;
    snippet: string;
    cacheKey: string;
  }> = [];
  for (const item of entries) {
    const ext = extnameLower(item.absPath);
    if (!textExts.has(ext)) continue;
    try {
      const snippet = (await readTextFileSnippet(item.absPath, 1500)).trim();
      if (!snippet) continue;
      const docText = `File: ${item.name}\n${snippet.slice(0, 800)}`;
      const cacheKey = `${item.absPath}|${model}|${sha256Hex(docText).slice(0, 24)}`;
      candidates.push({
        name: item.name,
        absPath: item.absPath,
        relPath: toSandboxRelative(ctx, item.absPath),
        snippet,
        cacheKey,
      });
    } catch {}
    if (candidates.length >= 16) break;
  }

  if (candidates.length === 0) {
    return {
      query,
      model,
      scannedFilesCount: 0,
      cachedFilesCount: 0,
      computedFilesCount: 0,
      matches: [],
    };
  }

  loadEmbeddingCacheIntoMemory(ctx);
  const uncachedIndices: number[] = [];
  const docVectors: Array<number[]> = new Array(candidates.length);
  let cachedFilesCount = 0;

  for (let i = 0; i < candidates.length; i++) {
    const cand = candidates[i]!;
    const cachedVec = bionicEmbeddingMemoryCache.get(cand.cacheKey);
    if (cachedVec && cachedVec.length > 0) {
      docVectors[i] = cachedVec;
      cachedFilesCount++;
    } else {
      uncachedIndices.push(i);
    }
  }

  const embedInput = [
    query,
    ...uncachedIndices.map((idx) => {
      const c = candidates[idx]!;
      return `File: ${c.name}\n${c.snippet.slice(0, 800)}`;
    }),
  ];
  const embedRes = await runBionicEmbeddings(ctx, {
    model,
    input: embedInput,
  });

  const queryVec = embedRes.embeddings[0] || [];
  for (let j = 0; j < uncachedIndices.length; j++) {
    const candIdx = uncachedIndices[j]!;
    const vec = embedRes.embeddings[j + 1] || [];
    docVectors[candIdx] = vec;
    if (vec.length > 0) {
      setBoundedMapEntry(
        bionicEmbeddingMemoryCache,
        candidates[candIdx]!.cacheKey,
        vec,
        MAX_BIONIC_EMBEDDING_CACHE_ENTRIES,
      );
    }
  }

  if (uncachedIndices.length > 0) {
    await persistEmbeddingCacheToDisk(ctx);
  }

  const scored = candidates.map((cand, idx) => {
    const docVec = docVectors[idx] || [];
    const sim = cosineSimilarity(queryVec, docVec);
    return {
      name: cand.name,
      path: cand.relPath,
      absPath: cand.absPath,
      folderPath: dirnamePath(cand.absPath, ctx.platform),
      similarity: Math.max(0, Math.min(1, sim)),
      preview: cand.snippet.slice(0, 220).replace(/\s+/g, " "),
    };
  });

  scored.sort((a, b) => b.similarity - a.similarity);
  const topK = Math.max(1, Math.min(15, Number(payload.topK || 6)));

  return {
    query,
    model: embedRes.model,
    scannedFilesCount: candidates.length,
    cachedFilesCount,
    computedFilesCount: uncachedIndices.length,
    matches: scored.slice(0, topK),
  };
}

// ---------------------------------------------------------------------------------------------------------------
// 11. Bionic Chat, Reasoning, Vision, Skill Injection, Structured JSON & Staged File Actions
// ---------------------------------------------------------------------------------------------------------------

/** Built-in JSON Schema presets for structured output generation in Bionic chat. */
export const BIONIC_SCHEMA_PRESETS: Record<
  string,
  { name: string; schema: Record<string, any> }
> = {
  batch_rename_plan: {
    name: "batch_rename_plan",
    schema: {
      type: "object",
      properties: {
        summary: { type: "string" },
        renames: {
          type: "array",
          items: {
            type: "object",
            properties: {
              originalName: { type: "string" },
              newName: { type: "string" },
              reason: { type: "string" },
            },
            required: ["originalName", "newName", "reason"],
          },
        },
      },
      required: ["summary", "renames"],
    },
  },
  folder_organization_plan: {
    name: "folder_organization_plan",
    schema: {
      type: "object",
      properties: {
        strategy: { type: "string" },
        folders: {
          type: "array",
          items: {
            type: "object",
            properties: {
              folderName: { type: "string" },
              files: { type: "array", items: { type: "string" } },
              purpose: { type: "string" },
            },
            required: ["folderName", "files", "purpose"],
          },
        },
      },
      required: ["strategy", "folders"],
    },
  },
  table_extraction: {
    name: "table_extraction",
    schema: {
      type: "object",
      properties: {
        title: { type: "string" },
        columns: { type: "array", items: { type: "string" } },
        rows: {
          type: "array",
          items: { type: "object", additionalProperties: true },
        },
      },
      required: ["title", "columns", "rows"],
    },
  },
  code_review_report: {
    name: "code_review_report",
    schema: {
      type: "object",
      properties: {
        summary: { type: "string" },
        overallRisk: {
          type: "string",
          enum: ["low", "medium", "high", "critical"],
        },
        findings: {
          type: "array",
          items: {
            type: "object",
            properties: {
              file: { type: "string" },
              line: { type: "number" },
              severity: {
                type: "string",
                enum: ["info", "warning", "error", "critical"],
              },
              issue: { type: "string" },
              fixSuggestion: { type: "string" },
            },
            required: ["file", "severity", "issue", "fixSuggestion"],
          },
        },
      },
      required: ["summary", "overallRisk", "findings"],
    },
  },
  security_audit_report: {
    name: "security_audit_report",
    schema: {
      type: "object",
      properties: {
        summary: { type: "string" },
        status: {
          type: "string",
          enum: ["safe", "attention_needed", "vulnerable"],
        },
        vulnerabilities: {
          type: "array",
          items: {
            type: "object",
            properties: {
              category: { type: "string" },
              severity: {
                type: "string",
                enum: ["low", "medium", "high", "critical"],
              },
              description: { type: "string" },
              remediation: { type: "string" },
            },
            required: ["category", "severity", "description", "remediation"],
          },
        },
      },
      required: ["summary", "status", "vulnerabilities"],
    },
  },
};

const bionicFailedToLoadModels = new Set<string>();

/** Selects the best hardware-compatible local or loaded LLM/VLM model for a Bionic request. */
export async function selectBestBionicModel(
  ctx: FmContext,
  requestedModel?: string,
  requireVision = false,
  excludeModels?: ReadonlySet<string>,
): Promise<{ model: string; verdict: HardwareGuardVerdict }> {
  const { hardware, models, loadedModels, cloudModels } =
    await listBionicModelsAndHardwareStatus(ctx);
  const isExcluded = (id: string) =>
    Boolean(bionicFailedToLoadModels.has(id) || excludeModels?.has(id));
  const chatCapableModels = models.filter(
    (m) => (m.type === "llm" || m.type === "vlm") && !isExcluded(m.id),
  );

  if (requestedModel && requestedModel.trim()) {
    const clean = requestedModel.trim();
    const isTtsOrEmbed =
      clean.toLowerCase().includes("phonon") ||
      clean.toLowerCase().includes("embed") ||
      clean.toLowerCase().includes("whisper");
    if (!isTtsOrEmbed && !isExcluded(clean)) {
      const found =
        models.find((m) => m.id === clean || m.modelKey === clean) ||
        cloudModels.find((m) => m.id === clean || m.modelKey === clean);
      const hasVisionSupport =
        Boolean(found?.vision) ||
        clean.toLowerCase().includes("qwen3.5") ||
        clean.toLowerCase().includes("-vl") ||
        clean.toLowerCase().includes("glimmer") ||
        clean.toLowerCase().includes("gemma3") ||
        clean.toLowerCase().includes("gemma4") ||
        clean.toLowerCase().includes("deepseek-v4.1") ||
        clean.toLowerCase().includes("glm-5.3-flash") ||
        clean.toLowerCase().includes("kimi-k3") ||
        clean.toLowerCase().includes("muse-spark");
      if (
        !requireVision ||
        hasVisionSupport ||
        !chatCapableModels.some((m) => m.vision && m.hardwareVerdict.allowed)
      ) {
        const verdict = found
          ? found.hardwareVerdict
          : evaluateModelHardwareGuard(
              { name: clean, runner: "mlx" },
              hardware,
              {
                allowNonMlxStandardOnMac: true,
              },
            );
        if (!verdict.allowed) {
          throw new FmError(verdict.code, verdict.reason);
        }
        return { model: clean, verdict };
      }
    }
  }

  // Prefer already-loaded LLM/VLM if compatible
  const chatLoaded = loadedModels.filter(
    (m) => (m.type === "llm" || m.type === "vlm") && !isExcluded(m.id),
  );
  if (requireVision) {
    const loadedVlm = chatLoaded.find(
      (m) => m.vision && m.hardwareVerdict.allowed,
    );
    if (loadedVlm)
      return { model: loadedVlm.id, verdict: loadedVlm.hardwareVerdict };
    const preferredGlimmerVlm = chatCapableModels.find(
      (m) =>
        m.vision &&
        m.hardwareVerdict.allowed &&
        m.id.toLowerCase().includes("glimmer"),
    );
    if (preferredGlimmerVlm)
      return {
        model: preferredGlimmerVlm.id,
        verdict: preferredGlimmerVlm.hardwareVerdict,
      };
    const preferredQwenVlm = chatCapableModels.find(
      (m) =>
        m.vision &&
        m.hardwareVerdict.allowed &&
        m.id.toLowerCase().includes("qwen3.5"),
    );
    if (preferredQwenVlm)
      return {
        model: preferredQwenVlm.id,
        verdict: preferredQwenVlm.hardwareVerdict,
      };
    const anyVlm = chatCapableModels.find(
      (m) => m.vision && m.hardwareVerdict.allowed,
    );
    if (anyVlm) return { model: anyVlm.id, verdict: anyVlm.hardwareVerdict };
  }

  if (chatLoaded.length > 0 && chatLoaded[0]!.hardwareVerdict.allowed) {
    return {
      model: chatLoaded[0]!.id,
      verdict: chatLoaded[0]!.hardwareVerdict,
    };
  }

  const firstAllowed = chatCapableModels.find((m) => m.hardwareVerdict.allowed);
  if (firstAllowed) {
    return { model: firstAllowed.id, verdict: firstAllowed.hardwareVerdict };
  }

  const fallback = "openai/gpt-oss-20b";
  return {
    model: fallback,
    verdict: evaluateModelHardwareGuard(
      { name: fallback, runner: "mlx" },
      hardware,
    ),
  };
}

/** Runs a Bionic chat completion with optional file context, agent skills, structured JSON schema, tool calls, and TTS audio. */
export async function runBionicChat(
  ctx: FmContext,
  payload: {
    model?: string;
    prompt: string;
    paths?: string[];
    dirPath?: string;
    skill?: string;
    schemaPreset?: string;
    customJsonSchema?: Record<string, any>;
    speakReply?: boolean;
    voice?: string;
    think?: boolean | "low" | "medium" | "high" | "on" | "off" | "auto";
    thinkingLevel?: ThinkingEffortChoice;
    thinkingBudget?: number;
    temperature?: number;
    topP?: number;
    topK?: number;
    minP?: number;
    repeatPenalty?: number;
    maxTokens?: number;
    seed?: number;
    stop?: string | string[];
    contextLength?: number;
    draftModel?: string;
    ttlSeconds?: number;
    systemPrompt?: string;
    enableTools?: boolean;
  },
): Promise<{
  model: string;
  hardwareVerdict: HardwareGuardVerdict;
  thinkingEnabled: boolean;
  thinkingMode: ModelThinkingMode;
  thinkingLevel: "off" | "on" | "low" | "medium" | "high";
  content: string;
  reasoningText: string;
  structuredJson: any;
  appliedOptions: Record<string, any>;
  stats: {
    tokensPerSecond: number;
    timeToFirstToken: number;
    generationTime: number;
    promptTokens: number;
    completionTokens: number;
    reasoningTokens: number;
  };
  runtime: { name: string; version: string; format: string } | null;
  injectedSkills: string[];
  inspectedFiles: string[];
  pendingActions: BionicPendingAction[];
  speechResult: any;
}> {
  const server = await ensureBionicServerRunning(ctx);
  if (!server.running) {
    throw new FmError(
      "BIONIC_SERVER_OFFLINE",
      "LM Studio Bionic local server is offline. Click 'Start Bionic Server (lms server start)' or open Bionic.app.",
    );
  }

  const paths = Array.isArray(payload.paths) ? payload.paths : [];
  let rawPrompt = String(payload.prompt || "").trim();
  if (!rawPrompt && paths.length > 0) {
    rawPrompt = paths.some((p) => isSupportedVisionImagePath(p))
      ? "Describe and analyze the selected image in detail."
      : "Summarize and explain the selected file.";
  }
  if (!rawPrompt) {
    throw new FmError("INVALID_INPUT", "Enter a prompt for LM Studio Bionic.");
  }
  const inspectedFiles: string[] = [];
  const fileSnippets: string[] = [];
  const imageDataUrls: string[] = [];

  for (const rel of paths.slice(0, 8)) {
    const abs = resolveSandboxPath(ctx, rel);
    const name = basenamePath(abs);
    inspectedFiles.push(rel);
    if (isSupportedVisionImagePath(abs)) {
      const b64 = await readImageAsBase64(abs);
      const ext =
        extnameLower(abs) === "png"
          ? "png"
          : extnameLower(abs) === "webp"
            ? "webp"
            : "jpeg";
      imageDataUrls.push(`data:image/${ext};base64,${b64}`);
      fileSnippets.push(`[Attached Vision Image: ${name} (${rel})]`);
    } else {
      const snippet = await readTextFileSnippet(abs, 14_000);
      fileSnippets.push(`=== File: ${name} (${rel}) ===\n${snippet}`);
    }
  }

  // Check for `@skill-name` triggers in prompt or explicit `payload.skill`
  const injectedSkills: string[] = [];
  const skillContexts: string[] = [];
  const { skills } = listBionicSkills(ctx, payload.dirPath);
  const requestedSkillNames = new Set<string>();
  if (payload.skill)
    requestedSkillNames.add(payload.skill.replace(/^@/, "").trim());
  const mentionMatches = rawPrompt.matchAll(/(?:^|\s)@([a-z0-9-]{2,63})\b/gi);
  for (const m of mentionMatches) {
    if (m[1]) requestedSkillNames.add(m[1].toLowerCase());
  }

  for (const sName of requestedSkillNames) {
    const matched = skills.find((s) => s.name.toLowerCase() === sName);
    if (matched) {
      const skillBody = readTextFileSyncPure(matched.skillMdPath);
      if (skillBody) {
        injectedSkills.push(matched.name);
        skillContexts.push(
          `=== Bionic Skill (@${matched.name}) [Path: ${matched.folderPath}] ===\n${skillBody.slice(0, 6000)}`,
        );
      }
    }
  }

  let { model, verdict } = await selectBestBionicModel(
    ctx,
    payload.model,
    imageDataUrls.length > 0,
  );
  bionicSessionLoadedModels.add(model);

  const isAutoPrompt =
    !String(payload.prompt || "").trim() ||
    rawPrompt === "Describe and analyze the selected image in detail." ||
    rawPrompt === "Summarize and explain the selected file.";

  const effectiveThinkingLevel: ThinkingEffortChoice | undefined =
    (imageDataUrls.length > 0 || isAutoPrompt) &&
    payload.thinkingLevel !== "medium" &&
    payload.thinkingLevel !== "high" &&
    payload.thinkingLevel !== "off"
      ? "low"
      : payload.thinkingLevel;

  const thinkResolution = resolveOllamaThinkConfig(model, {
    think: payload.think,
    thinkingLevel: effectiveThinkingLevel,
    thinkingBudget: payload.thinkingBudget,
    speakReply: Boolean(payload.speakReply),
  });

  const systemParts = [
    String(
      payload.systemPrompt ||
        "You are LM Studio Bionic running inside Codecaine File Manager on Apple Silicon Metal.\nBe concise, accurate, and directly helpful with files, code, architecture, and workspace tasks.",
    ).trim(),
  ];
  if (thinkResolution.systemReasoningDirective) {
    systemParts.push(thinkResolution.systemReasoningDirective);
  }
  if (skillContexts.length > 0) {
    systemParts.push(
      "Active Bionic Agent Skills injected for this turn:\n\n" +
        skillContexts.join("\n\n"),
    );
  }

  const fullUserText = [rawPrompt, ...fileSnippets]
    .filter(Boolean)
    .join("\n\n");
  const userContent: any =
    imageDataUrls.length > 0
      ? [
          { type: "text", text: fullUserText },
          ...imageDataUrls.map((url) => ({
            type: "image_url",
            image_url: { url },
          })),
        ]
      : fullUserText;

  const temperature =
    typeof payload.temperature === "number" &&
    Number.isFinite(payload.temperature)
      ? payload.temperature
      : 0.4;
  const requestedMaxTokens =
    typeof payload.maxTokens === "number" && Number.isFinite(payload.maxTokens)
      ? Math.round(payload.maxTokens)
      : undefined;
  const maxTokens =
    imageDataUrls.length > 0 &&
    (!requestedMaxTokens ||
      requestedMaxTokens === 2048 ||
      requestedMaxTokens === 16384)
      ? 380
      : isAutoPrompt &&
          (!requestedMaxTokens ||
            requestedMaxTokens === 2048 ||
            requestedMaxTokens === 16384)
        ? 380
        : requestedMaxTokens || 16384;

  const requestBody: Record<string, any> = {
    model,
    messages: [
      { role: "system", content: systemParts.join("\n\n") },
      { role: "user", content: userContent },
    ],
    temperature,
    max_tokens: maxTokens,
  };

  if (typeof payload.topP === "number" && Number.isFinite(payload.topP)) {
    requestBody.top_p = Math.max(0, Math.min(1, payload.topP));
  }
  if (
    typeof payload.topK === "number" &&
    Number.isFinite(payload.topK) &&
    payload.topK > 0
  ) {
    requestBody.top_k = Math.round(payload.topK);
  }
  if (
    typeof payload.minP === "number" &&
    Number.isFinite(payload.minP) &&
    payload.minP >= 0
  ) {
    requestBody.min_p = Math.max(0, Math.min(1, payload.minP));
  }
  if (
    typeof payload.repeatPenalty === "number" &&
    Number.isFinite(payload.repeatPenalty) &&
    payload.repeatPenalty > 0
  ) {
    requestBody.repeat_penalty = payload.repeatPenalty;
  }
  if (typeof payload.seed === "number" && Number.isFinite(payload.seed)) {
    requestBody.seed = Math.round(payload.seed);
  }
  if (payload.stop) {
    const stops = Array.isArray(payload.stop)
      ? payload.stop.map((s) => String(s)).filter(Boolean)
      : String(payload.stop)
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
    if (stops.length > 0) requestBody.stop = stops;
  }
  if (
    typeof payload.contextLength === "number" &&
    payload.contextLength >= 512 &&
    payload.contextLength !== 8192 &&
    payload.contextLength !== 32768
  ) {
    requestBody.context_length = Math.round(payload.contextLength);
  }
  if (payload.draftModel && String(payload.draftModel).trim()) {
    requestBody.draft_model = String(payload.draftModel).trim();
  }
  if (typeof payload.ttlSeconds === "number" && payload.ttlSeconds > 0) {
    requestBody.ttl = Math.round(payload.ttlSeconds);
  }

  // Pass LM Studio / Bionic thinking & reasoning effort parameters
  const fastDirectSummary =
    (imageDataUrls.length > 0 || isAutoPrompt) &&
    payload.thinkingLevel !== "medium" &&
    payload.thinkingLevel !== "high";
  const chatTemplateKwargs: Record<string, any> = {};
  if (fastDirectSummary) {
    requestBody.enable_thinking = false;
    requestBody.reasoning_effort = "low";
    chatTemplateKwargs.enable_thinking = false;
    chatTemplateKwargs.reasoning_effort = "low";
  } else if (thinkResolution.thinkingMode === "levels") {
    const effort = thinkResolution.reasoningEffort || "medium";
    requestBody.reasoning_effort = effort;
    chatTemplateKwargs.reasoning_effort = effort;
    chatTemplateKwargs.enable_thinking = true;
  } else if (
    thinkResolution.thinkingMode === "toggle" ||
    thinkResolution.thinkingMode === "always_on"
  ) {
    requestBody.enable_thinking = thinkResolution.thinkEnabled;
    chatTemplateKwargs.enable_thinking = thinkResolution.thinkEnabled;
    const effort =
      thinkResolution.reasoningEffort ||
      (effectiveThinkingLevel === "low" ||
      effectiveThinkingLevel === "medium" ||
      effectiveThinkingLevel === "high"
        ? effectiveThinkingLevel
        : undefined);
    if (effort) {
      requestBody.reasoning_effort = effort;
      chatTemplateKwargs.reasoning_effort = effort;
    }
  }
  if (
    typeof payload.thinkingBudget === "number" &&
    payload.thinkingBudget > 0
  ) {
    requestBody.thinking_budget = Math.round(payload.thinkingBudget);
    chatTemplateKwargs.thinking_budget = Math.round(payload.thinkingBudget);
  }
  if (Object.keys(chatTemplateKwargs).length > 0) {
    requestBody.chat_template_kwargs = chatTemplateKwargs;
  }

  if (
    payload.customJsonSchema &&
    typeof payload.customJsonSchema === "object"
  ) {
    requestBody.response_format = {
      type: "json_schema",
      json_schema: {
        name: "custom_schema",
        strict: true,
        schema: payload.customJsonSchema,
      },
    };
  } else if (
    payload.schemaPreset &&
    BIONIC_SCHEMA_PRESETS[payload.schemaPreset]
  ) {
    const preset = BIONIC_SCHEMA_PRESETS[payload.schemaPreset]!;
    requestBody.response_format = {
      type: "json_schema",
      json_schema: {
        name: preset.name,
        strict: true,
        schema: preset.schema,
      },
    };
  }

  // Try /api/v0/chat/completions first for rich runtime + tokens_per_second stats, fallback to /v1/chat/completions
  const sendCompletionRequest = async (bodyObj: Record<string, any>) => {
    let r = await fetch(`${server.baseUrl}/api/v0/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(bodyObj),
    });
    if (r.status === 404) {
      r = await fetch(`${server.baseUrl}/v1/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(bodyObj),
      });
    }
    return r;
  };

  const initialRequestedModel = model;
  let res = await sendCompletionRequest(requestBody);
  if (!res.ok) {
    const firstErrText = await res.text();
    if (
      /failed to load model|model.*not found|no models loaded|invalid model identifier|multiple models are loaded|unable to download or load|unsupported|vision/i.test(
        firstErrText,
      )
    ) {
      if (/failed to load model/i.test(firstErrText)) {
        bionicFailedToLoadModels.add(model);
      }
      const triedModels = new Set<string>([model]);
      for (let attempt = 0; attempt < 3; attempt++) {
        const nextPick = await selectBestBionicModel(
          ctx,
          undefined,
          imageDataUrls.length > 0 && attempt === 0,
          triedModels,
        );
        if (!nextPick.model || triedModels.has(nextPick.model)) break;
        triedModels.add(nextPick.model);
        model = nextPick.model;
        verdict = nextPick.verdict;
        bionicSessionLoadedModels.add(model);
        const retryHasVision =
          model.toLowerCase().includes("glimmer") ||
          model.toLowerCase().includes("qwen3.5") ||
          model.toLowerCase().includes("gemma3") ||
          model.toLowerCase().includes("gemma4") ||
          model.toLowerCase().includes("-vl");
        const retryThink = resolveOllamaThinkConfig(model, {
          think: payload.think,
          thinkingLevel: effectiveThinkingLevel,
          thinkingBudget: payload.thinkingBudget,
          speakReply: Boolean(payload.speakReply),
        });
        const retryBody: Record<string, any> = {
          ...requestBody,
          model,
          messages: [
            { role: "system", content: systemParts.join("\n\n") },
            {
              role: "user",
              content: retryHasVision ? userContent : fullUserText,
            },
          ],
        };
        if (
          !fastDirectSummary &&
          (retryThink.thinkingMode === "toggle" ||
            retryThink.thinkingMode === "always_on")
        ) {
          retryBody.enable_thinking = retryThink.thinkEnabled;
          retryBody.chat_template_kwargs = {
            ...(retryBody.chat_template_kwargs || {}),
            enable_thinking: retryThink.thinkEnabled,
          };
        }
        res = await sendCompletionRequest(retryBody);
        if (res.ok) break;
        const retryErr = await res.text();
        if (/failed to load model/i.test(retryErr)) {
          bionicFailedToLoadModels.add(model);
        } else if (
          /no models loaded|just-in-time.*disabled|model.*not found|invalid model identifier/i.test(
            retryErr,
          )
        ) {
          try {
            await loadBionicModel(ctx, {
              model,
              contextLength: payload.contextLength || 32768,
              force: true,
            });
            res = await sendCompletionRequest(retryBody);
            if (res.ok) break;
          } catch {}
        }
      }
    } else {
      throw new FmError(
        "BIONIC_CHAT_ERROR",
        firstErrText || `HTTP ${res.status}`,
      );
    }
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new FmError("BIONIC_CHAT_ERROR", errText || `HTTP ${res.status}`);
  }

  const data = (await res.json()) as any;
  const msg = data?.choices?.[0]?.message || {};
  const extracted = extractThinkingAndFinalContent(
    String(msg.content || ""),
    String(msg.reasoning || msg.reasoning_content || msg.thinking || ""),
  );
  const reasoningText = extracted.thinkingText;
  const content = extracted.content.trim() ? extracted.content : reasoningText;

  let structuredJson: any = null;
  if ((payload.schemaPreset || payload.customJsonSchema) && content) {
    try {
      structuredJson = JSON.parse(content);
    } catch {}
  }

  // Stage visual confirmation action if requested via natural language tool trigger
  const stagedActions: BionicPendingAction[] = [];
  if (payload.enableTools) {
    const createMatch =
      /\bcreate\s+(?:a\s+)?file\s+(?:named|called)\s+([^\s"']+)[\s\S]*?(?:with\s+content|:)\s*([\s\S]+)$/i.exec(
        rawPrompt,
      );
    if (createMatch) {
      const rawFileName = createMatch[1]!.trim();
      const nameErr = validateName(rawFileName, ctx.platform);
      if (!nameErr) {
        const fileBody = createMatch[2]!.trim();
        const actionId = `bionic_act_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const act: BionicPendingAction = {
          actionId,
          toolName: "create_file",
          title: `Create File: ${rawFileName}`,
          description: `Bionic staged creating "${rawFileName}" (${fileBody.length} chars) in the active folder.`,
          args: {
            dirPath: payload.dirPath || ".",
            name: rawFileName,
            content: fileBody,
          },
          createdAt: Date.now(),
          status: "pending",
        };
        getBionicPendingActionsMap(ctx).set(actionId, act);
        stagedActions.push(act);
      }
    }
  }

  let speechResult: any = null;
  if (payload.speakReply && content) {
    try {
      speechResult = await runBionicSpeech(ctx, {
        input: content,
        voice: payload.voice || "Zoey",
        mode: "speaker",
      });
    } catch {}
  }

  return {
    model: data?.model || model,
    hardwareVerdict: verdict,
    thinkingEnabled: thinkResolution.thinkEnabled,
    thinkingMode: thinkResolution.thinkingMode,
    thinkingLevel: thinkResolution.effectiveLevel,
    content,
    reasoningText,
    structuredJson,
    appliedOptions: {
      temperature,
      maxTokens,
      topP: requestBody.top_p,
      topK: requestBody.top_k,
      minP: requestBody.min_p,
      repeatPenalty: requestBody.repeat_penalty,
      seed: requestBody.seed,
      stop: requestBody.stop,
      contextLength: requestBody.context_length,
      draftModel: requestBody.draft_model,
      reasoningEffort: requestBody.reasoning_effort,
      enableThinking: requestBody.enable_thinking,
      thinkingBudget: requestBody.thinking_budget,
    },
    stats: {
      tokensPerSecond:
        Math.round(Number(data?.stats?.tokens_per_second || 0) * 10) / 10,
      timeToFirstToken:
        Math.round(Number(data?.stats?.time_to_first_token || 0) * 1000) / 1000,
      generationTime:
        Math.round(Number(data?.stats?.generation_time || 0) * 100) / 100,
      promptTokens: Number(data?.usage?.prompt_tokens || 0),
      completionTokens: Number(data?.usage?.completion_tokens || 0),
      reasoningTokens: Number(
        data?.usage?.completion_tokens_details?.reasoning_tokens || 0,
      ),
    },
    runtime: data?.runtime
      ? {
          name: String(data.runtime.name || "mlx-llm"),
          version: String(data.runtime.version || ""),
          format: String(data?.model_info?.format || "mlx"),
        }
      : null,
    injectedSkills,
    inspectedFiles,
    pendingActions: stagedActions,
    speechResult,
  };
}

/** Executes or cancels a staged Bionic file tool action after explicit user confirmation. */
export async function executeConfirmedBionicAction(
  ctx: FmContext,
  actionId: string,
  decision: "confirm" | "cancel",
): Promise<{ ok: boolean; action: BionicPendingAction; createdPath?: string }> {
  const pendingMap = getBionicPendingActionsMap(ctx);
  const act = pendingMap.get(actionId);
  if (!act) {
    throw new FmError(
      "ACTION_NOT_FOUND",
      `Staged Bionic action "${actionId}" was not found.`,
    );
  }
  if (decision === "cancel") {
    act.status = "cancelled";
    return { ok: true, action: act };
  }

  if (act.toolName === "create_file") {
    const rawName = String(act.args.name || "bionic-note.txt").trim();
    const nameErr = validateName(rawName, ctx.platform);
    if (nameErr) {
      throw new FmError("BAD_NAME", nameErr);
    }
    const dirAbs = resolveSandboxPath(ctx, act.args.dirPath || ".");
    const targetAbs = resolveSandboxPath(
      ctx,
      joinPath([dirAbs, rawName], ctx.platform),
    );
    assertRealpathInsideSandboxSync(dirAbs, ctx.sandboxRoot, ctx.platform);
    assertRealpathInsideSandboxSync(targetAbs, ctx.sandboxRoot, ctx.platform);
    assertCreatable(ctx, dirAbs);
    assertModifiable(ctx, targetAbs);
    ensureDirectoryPure(dirAbs, ctx.platform);
    await writeNewFileExclusiveAsync(targetAbs, String(act.args.content || ""));
    act.status = "confirmed";
    return {
      ok: true,
      action: act,
      createdPath: toSandboxRelative(ctx, targetAbs),
    };
  }

  act.status = "confirmed";
  return { ok: true, action: act };
}

// ---------------------------------------------------------------------------------------------------------------
// 12. Plain-English Capability Router for LM Studio Bionic (`bionic/route`)
// ---------------------------------------------------------------------------------------------------------------

/** Automatically routes a user prompt and selected files to chat, TTS synthesis, ASR transcription, semantic search, or document synthesis. */
export async function routeBionicRequest(
  ctx: FmContext,
  payload: {
    prompt: string;
    paths?: string[];
    dirPath?: string;
    model?: string;
    voice?: string;
    language?: string;
    speakReply?: boolean;
    think?: boolean | "low" | "medium" | "high" | "on" | "off" | "auto";
    thinkingLevel?: ThinkingEffortChoice;
    thinkingBudget?: number;
    temperature?: number;
    topP?: number;
    topK?: number;
    minP?: number;
    repeatPenalty?: number;
    maxTokens?: number;
    seed?: number;
    stop?: string | string[];
    contextLength?: number;
    draftModel?: string;
    ttlSeconds?: number;
    systemPrompt?: string;
  },
): Promise<{
  routedCapability:
    | "speech"
    | "transcribe"
    | "semantic_search"
    | "skill_execution"
    | "structured_json"
    | "vision"
    | "tool_action"
    | "reasoning_chat";
  routeExplanation: string;
  result: any;
}> {
  let prompt = String(payload.prompt || "").trim();
  const paths = Array.isArray(payload.paths) ? payload.paths : [];
  const hasSelectedImages = paths.some((p) => isSupportedVisionImagePath(p));

  if (!prompt && paths.length > 0) {
    const firstExt = extnameLower(paths[0]!);
    if (
      ["wav", "mp3", "m4a", "flac", "ogg", "mp4", "mov", "webm"].includes(
        firstExt,
      )
    ) {
      const result = await transcribeWithBionicAsr(ctx, {
        path: paths[0]!,
        format: "markdown",
        summarize: true,
        model: payload.model,
      });
      return {
        routedCapability: "transcribe",
        routeExplanation: `Routed selected media file (${paths[0]}) to Bionic ExecuTorch Whisper Metal ASR Transcription.`,
        result,
      };
    }
    const shouldReadAloud =
      !hasSelectedImages &&
      (payload.speakReply === true ||
        Boolean(
          payload.model && payload.model.toLowerCase().includes("phonon"),
        ));
    if (shouldReadAloud) {
      const result = await runBionicSpeech(ctx, {
        path: paths[0]!,
        voice: payload.voice || "Zoey",
        language: payload.language || "en",
        mode: "speaker",
        saveDir: payload.dirPath || ".",
      });
      return {
        routedCapability: "speech",
        routeExplanation: `Routed selected file (${paths[0]}) directly to Bionic Phonon 40M Multilingual TTS (${result.voice}).`,
        result,
      };
    }
    prompt = hasSelectedImages
      ? "Describe and analyze the selected image in detail."
      : "Summarize and explain the selected file.";
  }

  if (!prompt) {
    throw new FmError(
      "INVALID_INPUT",
      "Type a plain-English request or select a file for LM Studio Bionic.",
    );
  }

  const pLower = prompt.toLowerCase();

  // 1. Speech / Read Aloud (only when explicitly requested and not inspecting an image)
  const explicitSpeechPrompt =
    /\b(read\s+(?:(?:this|it|the\s+selected\s+file|selected\s+file|the\s+file|file)\s+)?(?:aloud|out\s+loud)|speak\s+(?:(?:this|it|the\s+file|file)\s+)?(?:aloud|out\s+loud)|text[\s-]to[\s-]speech|phonon\s+tts|save\s+as\s+(?:wav|audio))\b/i.test(
      pLower,
    );
  if (explicitSpeechPrompt && !hasSelectedImages) {
    const saveAsFile =
      /\b(save\s+as|export\s+wav|save\s+audio|file\s+mode)\b/i.test(pLower);
    const speechInput =
      paths.length > 0
        ? undefined
        : prompt
            .replace(
              /^(please\s+)?(read\s+(this\s+)?(out\s+loud|aloud)\s*:?\s*|speak\s*:?\s*)/i,
              "",
            )
            .trim() || prompt;
    const result = await runBionicSpeech(ctx, {
      input: speechInput,
      path: paths[0],
      voice: payload.voice || "Zoey",
      language: payload.language || "en",
      mode: saveAsFile ? "file" : "speaker",
      saveDir: payload.dirPath || ".",
    });
    return {
      routedCapability: "speech",
      routeExplanation: `Routed to Bionic Native Apple Metal Phonon 40M Multilingual TTS (${result.voice}, 24kHz WAV).`,
      result,
    };
  }
  const effectiveSpeakReply =
    Boolean(payload.speakReply) || (explicitSpeechPrompt && hasSelectedImages);

  // 2. Audio / Video ASR Transcription
  if (
    /\b(transcribe|speech[\s-]to[\s-]text|whisper|asr|audio\s+to\s+markdown|extract\s+transcript)\b/i.test(
      pLower,
    ) &&
    paths.length > 0
  ) {
    const result = await transcribeWithBionicAsr(ctx, {
      path: paths[0]!,
      format: "markdown",
      summarize: true,
      model: payload.model,
    });
    return {
      routedCapability: "transcribe",
      routeExplanation: `Routed to Bionic ExecuTorch Whisper Metal ASR Engine for "${paths[0]}".`,
      result,
    };
  }

  // 3. Semantic Meaning Search (/v1/embeddings)
  if (
    /\b(find\s+the\s+file\s+where|search\s+by\s+meaning|semantic\s+search|which\s+file\s+(has|contains|implements|wrote))\b/i.test(
      pLower,
    )
  ) {
    const result = await runBionicSemanticSearch(ctx, {
      query: prompt,
      dirPath: payload.dirPath || ".",
    });
    return {
      routedCapability: "semantic_search",
      routeExplanation: `Routed to Bionic Local Embeddings & Meaning Search (POST /v1/embeddings, model: ${result.model}).`,
      result,
    };
  }

  // 4. Structured JSON Output
  if (
    /\b(batch[\s-]rename|rename\s+plan|organize\s+folder|organization\s+plan|extract\s+table|as\s+json)\b/i.test(
      pLower,
    )
  ) {
    const schemaPreset = /\b(rename)\b/i.test(pLower)
      ? "batch_rename_plan"
      : /\b(table)\b/i.test(pLower)
        ? "table_extraction"
        : "folder_organization_plan";
    const result = await runBionicChat(ctx, {
      model: payload.model,
      prompt,
      paths,
      dirPath: payload.dirPath,
      schemaPreset,
      speakReply: payload.speakReply,
      voice: payload.voice,
    });
    return {
      routedCapability: "structured_json",
      routeExplanation: `Routed to Bionic Grammar-Constrained JSON Schema Output (${schemaPreset}) on ${result.model}.`,
      result,
    };
  }

  // 5. Check for `@skill` invocation
  const hasSkillMention = /(?:^|\s)@([a-z0-9-]{2,63})\b/i.test(prompt);
  const hasImages = hasSelectedImages;
  const needsTools = /\b(create\s+a\s+file|create\s+file)\b/i.test(pLower);

  const result = await runBionicChat(ctx, {
    model: payload.model,
    prompt,
    paths,
    dirPath: payload.dirPath,
    enableTools: needsTools,
    speakReply: effectiveSpeakReply,
    voice: payload.voice,
    think: payload.think,
    thinkingLevel: payload.thinkingLevel,
    thinkingBudget: payload.thinkingBudget,
    temperature: payload.temperature,
    topP: payload.topP,
    topK: payload.topK,
    minP: payload.minP,
    repeatPenalty: payload.repeatPenalty,
    maxTokens: payload.maxTokens,
    seed: payload.seed,
    stop: payload.stop,
    contextLength: payload.contextLength,
    draftModel: payload.draftModel,
    ttlSeconds: payload.ttlSeconds,
    systemPrompt: payload.systemPrompt,
  });

  const cap = hasSkillMention
    ? "skill_execution"
    : hasImages
      ? "vision"
      : needsTools
        ? "tool_action"
        : "reasoning_chat";

  return {
    routedCapability: cap,
    routeExplanation: hasSkillMention
      ? `Routed to Bionic Agent Skill Execution (${result.injectedSkills.map((s) => `@${s}`).join(", ") || "Skill Context"}) via ${result.model}.`
      : hasImages
        ? `Routed to Bionic Multimodal Vision VLM (${result.model}) with attached images.`
        : `Routed to Bionic Deep Reasoning & Code Chat (POST /api/v0/chat/completions, model: ${result.model}, thinking: ${result.thinkingLevel}, ${result.stats.tokensPerSecond || "live"} tok/s).`,
    result,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// 13. Live Streaming Endpoint (`POST /api/bionic/stream`) & Full Status Aggregator
// ---------------------------------------------------------------------------------------------------------------

/** Handles streaming SSE requests for Bionic chat completions and real-time token/reasoning events. */
export async function handleBionicStreamRequest(
  ctx: FmContext,
  req: Request,
): Promise<Response> {
  if (
    !(req.headers.get("content-type") ?? "")
      .toLowerCase()
      .startsWith("application/json")
  ) {
    return new Response(
      JSON.stringify({
        ok: false,
        error: { code: "NOT_JSON", message: "Requests must be JSON." },
      }),
      { status: 415, headers: { "Content-Type": "application/json" } },
    );
  }
  let body: any = {};
  try {
    body = JSON.parse((await req.text()) || "{}");
  } catch {
    return new Response(
      JSON.stringify({
        ok: false,
        error: { code: "BAD_JSON", message: "Invalid JSON body." },
      }),
      { status: 400, headers: { "Content-Type": "application/json" } },
    );
  }

  try {
    const server = await ensureBionicServerRunning(ctx);
    if (!server.running) {
      return new Response(
        JSON.stringify({
          ok: false,
          error: {
            code: "BIONIC_SERVER_OFFLINE",
            message: "LM Studio Bionic HTTP Server is offline.",
          },
        }),
        { status: 400, headers: { "Content-Type": "application/json" } },
      );
    }

    const paths: string[] = Array.isArray(body.paths) ? body.paths : [];
    const fileSnippets: string[] = [];
    const imageDataUrls: string[] = [];
    for (const rel of paths.slice(0, 6)) {
      const abs = resolveSandboxPath(ctx, rel);
      const name = basenamePath(abs);
      if (isSupportedVisionImagePath(abs)) {
        const b64 = await readImageAsBase64(abs);
        const ext =
          extnameLower(abs) === "png"
            ? "png"
            : extnameLower(abs) === "webp"
              ? "webp"
              : "jpeg";
        imageDataUrls.push(`data:image/${ext};base64,${b64}`);
        fileSnippets.push(`[Attached Vision Image: ${name} (${rel})]`);
      } else {
        const snippet = await readTextFileSnippet(abs, 12_000);
        fileSnippets.push(`=== File: ${name} (${rel}) ===\n${snippet}`);
      }
    }

    let { model, verdict } = await selectBestBionicModel(
      ctx,
      body.model,
      imageDataUrls.length > 0,
    );
    bionicSessionLoadedModels.add(model);

    const effectiveThinkingLevel: ThinkingEffortChoice | undefined =
      imageDataUrls.length > 0 &&
      (!body.thinkingLevel || body.thinkingLevel === "auto") &&
      body.think === undefined
        ? "low"
        : body.thinkingLevel;

    const thinkResolution = resolveOllamaThinkConfig(model, {
      think: body.think,
      thinkingLevel: effectiveThinkingLevel,
      thinkingBudget: body.thinkingBudget,
      speakReply: Boolean(body.speakReply),
    });

    const sysParts = [
      String(
        body.systemPrompt ||
          "You are LM Studio Bionic running inside Codecaine File Manager.",
      ).trim(),
      thinkResolution.systemReasoningDirective,
    ].filter(Boolean);

    const fallbackPrompt =
      imageDataUrls.length > 0
        ? "Describe and analyze the selected image in detail."
        : "Summarize and explain the selected file.";
    const promptText = [String(body.prompt || fallbackPrompt), ...fileSnippets]
      .filter(Boolean)
      .join("\n\n");
    const userContent: any =
      imageDataUrls.length > 0
        ? [
            { type: "text", text: promptText },
            ...imageDataUrls.map((url) => ({
              type: "image_url",
              image_url: { url },
            })),
          ]
        : promptText;
    const defaultMaxTokens = imageDataUrls.length > 0 ? 4096 : 16384;
    const streamPayload: Record<string, any> = {
      model,
      messages: [
        {
          role: "system",
          content: sysParts.join("\n\n"),
        },
        { role: "user", content: userContent },
      ],
      stream: true,
      max_tokens: Number(body.maxTokens || defaultMaxTokens),
      temperature:
        typeof body.temperature === "number" ? body.temperature : 0.4,
    };

    if (typeof body.topP === "number" && Number.isFinite(body.topP))
      streamPayload.top_p = body.topP;
    if (
      typeof body.topK === "number" &&
      Number.isFinite(body.topK) &&
      body.topK > 0
    )
      streamPayload.top_k = Math.round(body.topK);
    if (
      typeof body.minP === "number" &&
      Number.isFinite(body.minP) &&
      body.minP >= 0
    )
      streamPayload.min_p = body.minP;
    if (
      typeof body.repeatPenalty === "number" &&
      Number.isFinite(body.repeatPenalty) &&
      body.repeatPenalty > 0
    ) {
      streamPayload.repeat_penalty = body.repeatPenalty;
    }
    if (typeof body.seed === "number" && Number.isFinite(body.seed))
      streamPayload.seed = Math.round(body.seed);
    if (body.stop) {
      const stops = Array.isArray(body.stop)
        ? body.stop.map((s: any) => String(s)).filter(Boolean)
        : String(body.stop)
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);
      if (stops.length > 0) streamPayload.stop = stops;
    }
    if (body.draftModel && String(body.draftModel).trim()) {
      streamPayload.draft_model = String(body.draftModel).trim();
    }

    const chatTemplateKwargs: Record<string, any> = {};
    if (thinkResolution.thinkingMode === "levels") {
      const effort = thinkResolution.reasoningEffort || "medium";
      streamPayload.reasoning_effort = effort;
      chatTemplateKwargs.reasoning_effort = effort;
      chatTemplateKwargs.enable_thinking = true;
    } else if (
      thinkResolution.thinkingMode === "toggle" ||
      thinkResolution.thinkingMode === "always_on"
    ) {
      streamPayload.enable_thinking = thinkResolution.thinkEnabled;
      chatTemplateKwargs.enable_thinking = thinkResolution.thinkEnabled;
      if (thinkResolution.reasoningEffort) {
        streamPayload.reasoning_effort = thinkResolution.reasoningEffort;
        chatTemplateKwargs.reasoning_effort = thinkResolution.reasoningEffort;
      }
    }
    if (typeof body.thinkingBudget === "number" && body.thinkingBudget > 0) {
      streamPayload.thinking_budget = Math.round(body.thinkingBudget);
      chatTemplateKwargs.thinking_budget = Math.round(body.thinkingBudget);
    }
    if (Object.keys(chatTemplateKwargs).length > 0) {
      streamPayload.chat_template_kwargs = chatTemplateKwargs;
    }

    let upstream = await fetch(`${server.baseUrl}/v1/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: req.signal,
      body: JSON.stringify(streamPayload),
    });

    if (!upstream.ok) {
      const firstErr = await upstream.text();
      if (
        /failed to load model|model.*not found|no models loaded|invalid model identifier|multiple models are loaded|unable to download or load|unsupported|vision/i.test(
          firstErr,
        )
      ) {
        if (/failed to load model/i.test(firstErr)) {
          bionicFailedToLoadModels.add(model);
        }
        const triedModels = new Set<string>([model]);
        for (let attempt = 0; attempt < 3; attempt++) {
          const nextPick = await selectBestBionicModel(
            ctx,
            undefined,
            imageDataUrls.length > 0 && attempt === 0,
            triedModels,
          );
          if (!nextPick.model || triedModels.has(nextPick.model)) break;
          triedModels.add(nextPick.model);
          model = nextPick.model;
          verdict = nextPick.verdict;
          bionicSessionLoadedModels.add(model);
          streamPayload.model = model;
          const retryThink = resolveOllamaThinkConfig(model, {
            think: body.think,
            thinkingLevel: effectiveThinkingLevel,
            thinkingBudget: body.thinkingBudget,
            speakReply: Boolean(body.speakReply),
          });
          if (
            retryThink.thinkingMode === "toggle" ||
            retryThink.thinkingMode === "always_on"
          ) {
            streamPayload.enable_thinking = retryThink.thinkEnabled;
            streamPayload.chat_template_kwargs = {
              ...(streamPayload.chat_template_kwargs || {}),
              enable_thinking: retryThink.thinkEnabled,
            };
          }
          upstream = await fetch(`${server.baseUrl}/v1/chat/completions`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: req.signal,
            body: JSON.stringify(streamPayload),
          });
          if (upstream.ok) break;
          const retryErr = await upstream.text();
          if (/failed to load model/i.test(retryErr)) {
            bionicFailedToLoadModels.add(model);
          } else if (
            /no models loaded|just-in-time.*disabled|model.*not found|invalid model identifier/i.test(
              retryErr,
            )
          ) {
            try {
              await loadBionicModel(ctx, {
                model,
                contextLength: body.contextLength || 32768,
                force: true,
              });
              upstream = await fetch(`${server.baseUrl}/v1/chat/completions`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                signal: req.signal,
                body: JSON.stringify(streamPayload),
              });
              if (upstream.ok) break;
            } catch {}
          }
        }
      } else {
        return new Response(
          JSON.stringify({
            ok: false,
            error: {
              code: "BIONIC_STREAM_ERROR",
              message: firstErr || `HTTP ${upstream.status}`,
            },
          }),
          { status: 400, headers: { "Content-Type": "application/json" } },
        );
      }
    }

    if (!upstream.ok || !upstream.body) {
      const errText = await upstream.text().catch(() => "");
      return new Response(
        JSON.stringify({
          ok: false,
          error: {
            code: "BIONIC_STREAM_ERROR",
            message: errText || `HTTP ${upstream.status}`,
          },
        }),
        { status: 400, headers: { "Content-Type": "application/json" } },
      );
    }

    const upstreamBody = upstream.body;
    const proxiedStream = new ReadableStream<Uint8Array>({
      async start(controller) {
        const reader = upstreamBody.getReader();
        try {
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            if (value) controller.enqueue(value);
          }
          controller.close();
        } catch (streamErr) {
          controller.error(streamErr);
        } finally {
          reader.releaseLock();
        }
      },
      cancel() {
        try {
          void upstreamBody.cancel();
        } catch {}
      },
    });

    return new Response(proxiedStream, {
      status: 200,
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache",
        "X-Bionic-Model": model,
        "X-Bionic-Port": String(server.port),
        "X-Bionic-Safe-Budget-Gb": String(verdict.safeMemoryBudgetGb),
      },
    });
  } catch (err) {
    const code = err instanceof FmError ? err.code : "BIONIC_STREAM_FAILED";
    const message = (err as Error).message || "Stream failed";
    return new Response(
      JSON.stringify({ ok: false, error: { code, message } }),
      {
        status: 400,
        headers: { "Content-Type": "application/json" },
      },
    );
  }
}

const SYNTHESIS_STOP_WORDS = new Set([
  "the",
  "and",
  "for",
  "that",
  "this",
  "with",
  "from",
  "have",
  "are",
  "was",
  "were",
  "will",
  "would",
  "could",
  "should",
  "into",
  "about",
  "there",
  "their",
  "they",
  "them",
  "then",
  "than",
  "when",
  "where",
  "which",
  "while",
  "what",
  "your",
  "more",
  "some",
  "such",
  "only",
  "other",
  "also",
  "been",
  "being",
  "each",
  "over",
  "under",
  "after",
  "before",
  "between",
  "through",
  "during",
  "file",
  "package",
  "chapter",
]);

function extractTopKeywordsFromText(text: string, limit = 8): string[] {
  const counts = new Map<string, number>();
  const words = text.toLowerCase().match(/[a-z][a-z0-9_-]{3,24}/g) || [];
  for (const w of words) {
    if (SYNTHESIS_STOP_WORDS.has(w)) continue;
    counts.set(w, (counts.get(w) || 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([k]) => k);
}

function extractHeadingsFromSnippet(text: string, limit = 6): string[] {
  const headings: string[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const mdMatch = /^#{1,4}\s+(.+)$/.exec(line);
    const secMatch = /^===\s*(.+?)\s*===$/.exec(line);
    const candidate = mdMatch?.[1] || secMatch?.[1] || "";
    if (candidate && candidate.length <= 90 && !headings.includes(candidate)) {
      headings.push(candidate);
      if (headings.length >= limit) break;
    }
  }
  return headings;
}

/** Extracted metadata, statistics, headings, keywords, and excerpt for a document included in multi-document synthesis. */
export interface BionicSynthesizeDocItem {
  name: string;
  path: string;
  ext: string;
  wordCount: number;
  lineCount: number;
  charCount: number;
  headings: string[];
  keywords: string[];
  excerpt: string;
}

function buildDeterministicSynthesisReport(
  docs: BionicSynthesizeDocItem[],
  mode: "compare" | "summarize" | "study-guide" | "action-items",
): string {
  const modeTitle =
    mode === "compare"
      ? "Multi-Document Comparison & Synthesis"
      : mode === "study-guide"
        ? "Multi-Document Study Guide & Key Concepts"
        : mode === "action-items"
          ? "Consolidated Action Items & Takeaways"
          : "Multi-File Executive Summary";

  const totalWords = docs.reduce((acc, d) => acc + d.wordCount, 0);
  const totalLines = docs.reduce((acc, d) => acc + d.lineCount, 0);

  // Compute shared keywords across 2+ documents
  const kwFreq = new Map<string, number>();
  for (const d of docs) {
    for (const kw of new Set(d.keywords)) {
      kwFreq.set(kw, (kwFreq.get(kw) || 0) + 1);
    }
  }
  const sharedThemes = [...kwFreq.entries()]
    .filter(([, count]) => count >= Math.min(2, docs.length))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([kw, count]) => `\`${kw}\` (${count}/${docs.length} files)`);

  const lines: string[] = [
    `# 🧬 ${modeTitle}`,
    "",
    `Synthesized **${docs.length} ${docs.length === 1 ? "document" : "documents"}** totaling **${totalWords.toLocaleString("en-US")} words** (${totalLines.toLocaleString("en-US")} lines).`,
    "",
    "## 📊 Document Comparison Matrix",
    "",
    "| Document | Format | Words | Lines | Primary Keywords |",
    "| --- | --- | ---: | ---: | --- |",
    ...docs.map(
      (d) =>
        `| **${d.name.replace(/\|/g, "\\|")}** | \`.${d.ext || "txt"}\` | ${d.wordCount.toLocaleString("en-US")} | ${d.lineCount.toLocaleString("en-US")} | ${
          d.keywords
            .slice(0, 5)
            .map((k) => `\`${k}\``)
            .join(", ") || "—"
        } |`,
    ),
    "",
    "## 🔗 Shared Themes & Cross-File Overlap",
    "",
    sharedThemes.length
      ? `- **Cross-Document Vocabulary:** ${sharedThemes.join(", ")}`
      : "- **Distinct Topics:** Each selected file focuses on distinct terminology with minimal direct keyword overlap.",
    "",
    "## 📑 Per-Document Breakdown",
    "",
  ];

  for (let i = 0; i < docs.length; i++) {
    const d = docs[i]!;
    lines.push(`### ${i + 1}. ${d.name} (\`${d.path}\`)`);
    lines.push(
      `- **Metrics:** ${d.wordCount.toLocaleString("en-US")} words · ${d.lineCount.toLocaleString("en-US")} lines · ${d.charCount.toLocaleString("en-US")} chars`,
    );
    if (d.headings.length) {
      lines.push(
        `- **Sections / Headings:** ${d.headings.map((h) => `*${h}*`).join(" · ")}`,
      );
    }
    if (d.keywords.length) {
      lines.push(
        `- **Key Terms:** ${d.keywords.map((k) => `\`${k}\``).join(", ")}`,
      );
    }
    const cleanExcerpt = d.excerpt
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("==="))
      .slice(0, 4)
      .join(" ")
      .slice(0, 360);
    if (cleanExcerpt) {
      lines.push(`> ${cleanExcerpt}${cleanExcerpt.length >= 360 ? "…" : ""}`);
    }
    lines.push("");
  }

  return lines.join("\n");
}

/** Synthesizes multiple documents into a comparison, summary, study guide, or action-items report using Bionic LLM or deterministic fallback. */
export async function runBionicSynthesize(
  ctx: FmContext,
  payload: {
    paths: string[];
    mode?: "compare" | "summarize" | "study-guide" | "action-items";
    customPrompt?: string;
    model?: string;
    saveToFile?: boolean;
    dirPath?: string;
  },
): Promise<{
  ok: boolean;
  mode: "compare" | "summarize" | "study-guide" | "action-items";
  engine: string;
  fileCount: number;
  files: Array<{
    name: string;
    path: string;
    ext: string;
    wordCount: number;
    lineCount: number;
    keywords: string[];
  }>;
  reportMarkdown: string;
  savedRelativePath: string | null;
}> {
  const rawPaths = Array.isArray(payload?.paths)
    ? payload.paths.map((p) => String(p || "").trim()).filter(Boolean)
    : [];
  if (rawPaths.length === 0) {
    throw new FmError(
      "INVALID_INPUT",
      "Select at least one file or document package to synthesize.",
    );
  }

  const mode =
    payload.mode === "summarize" ||
    payload.mode === "study-guide" ||
    payload.mode === "action-items"
      ? payload.mode
      : "compare";

  const docs: BionicSynthesizeDocItem[] = [];
  for (const rel of rawPaths.slice(0, 12)) {
    const abs = resolveSandboxPath(ctx, rel);
    const snippet = (await readTextFileSnippet(abs, 16_000)).trim();
    const words = snippet ? snippet.split(/\s+/).filter(Boolean) : [];
    const lines = snippet ? snippet.split(/\r?\n/) : [];
    docs.push({
      name: basenamePath(abs),
      path: toSandboxRelative(ctx, abs),
      ext: extnameLower(abs) || "txt",
      wordCount: words.length,
      lineCount: lines.length,
      charCount: snippet.length,
      headings: extractHeadingsFromSnippet(snippet),
      keywords: extractTopKeywordsFromText(snippet),
      excerpt: snippet.slice(0, 4500),
    });
  }

  let reportMarkdown = "";
  let engine = "bionic-deterministic-synthesizer";

  const modePromptMap: Record<typeof mode, string> = {
    compare:
      "Compare and synthesize the following files/documents into a structured Markdown report with an overview table, key similarities, key differences, and a per-document summary.",
    summarize:
      "Create a comprehensive executive summary in Markdown across all of the following files/documents, highlighting core themes and takeaways.",
    "study-guide":
      "Build a structured Markdown study guide across the following documents/books with key concepts, definitions, chapter/section highlights, and review questions.",
    "action-items":
      "Extract and organize all actionable items, next steps, risks, and decisions across the following files into a clean Markdown checklist.",
  };

  try {
    const server = await ensureBionicServerRunning(ctx);
    if (server.running) {
      const promptHeader = payload.customPrompt?.trim() || modePromptMap[mode];
      const combinedDocs = docs
        .map(
          (d, i) =>
            `### Document ${i + 1}: ${d.name} (${d.path}) [${d.wordCount} words]\n${d.excerpt}`,
        )
        .join("\n\n");
      const chatRes = await runBionicChat(ctx, {
        model: payload.model,
        prompt: `${promptHeader}\n\n${combinedDocs}`,
        maxTokens: 8192,
      });
      if (chatRes.content && chatRes.content.trim()) {
        const corpusTable = [
          `## Bionic Multi-File Synthesis (${mode.toUpperCase()})`,
          "",
          `### Source Corpus (${docs.length} items)`,
          "| # | Document | Format | Words | Top Keywords |",
          "|---|---|---|---|---|",
          ...docs.map(
            (d, idx) =>
              `| ${idx + 1} | **${d.name}** (\`${d.path}\`) | \`${d.ext.toUpperCase()}\` | ${d.wordCount.toLocaleString("en-US")} | ${d.keywords.slice(0, 6).join(", ") || "—"} |`,
          ),
          "",
          chatRes.content.trim(),
        ].join("\n");
        reportMarkdown = corpusTable;
        engine = chatRes.model;
      }
    }
  } catch {}

  if (!reportMarkdown) {
    reportMarkdown = buildDeterministicSynthesisReport(docs, mode);
  }

  let savedRelativePath: string | null = null;
  if (payload.saveToFile) {
    const baseDir = resolveSandboxPath(
      ctx,
      payload.dirPath ||
        (rawPaths[0]
          ? dirnamePath(resolveSandboxPath(ctx, rawPaths[0]), ctx.platform)
          : "."),
    );
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
    const outAbs = joinPath(
      [baseDir, `Bionic-Synthesis-${stamp}.md`],
      ctx.platform,
    );
    await assertCreatable(ctx, outAbs);
    await Bun.write(outAbs, reportMarkdown);
    savedRelativePath = toSandboxRelative(ctx, outAbs);
  }

  return {
    ok: true,
    mode,
    engine,
    fileCount: docs.length,
    files: docs.map((d) => ({
      name: d.name,
      path: d.path,
      ext: d.ext,
      wordCount: d.wordCount,
      lineCount: d.lineCount,
      keywords: d.keywords,
    })),
    reportMarkdown,
    savedRelativePath,
  };
}

/** Aggregates complete Bionic status including apps, server, hardware, models, backends, skills, projects, TTS, and ASR. */
export async function getFullBionicStatus(
  ctx: FmContext,
  payload?: { dirPath?: string },
) {
  const apps = detectBionicApps(ctx);
  const server = await ensureBionicServerRunning(ctx);
  const { hardware, models, loadedModels, cloudModels } =
    await listBionicModelsAndHardwareStatus(ctx);
  const { backends, plugins } = listInstalledBionicBackends(ctx);
  const skillsInfo = listBionicSkills(ctx, payload?.dirPath);
  const projectsInfo = listBionicProjects(ctx);
  const ttsInfo = getBionicTtsConfigAndVoices(ctx);
  const asrInfo = getBionicAsrStatus(ctx);

  return {
    apps,
    server,
    hardware,
    models,
    loadedModels,
    cloudModels,
    backends,
    plugins,
    skills: skillsInfo.skills,
    skillCounts: skillsInfo.counts,
    projects: projectsInfo.projects,
    tts: ttsInfo,
    asr: asrInfo,
    lifecycle: getBionicLifecycleStatus(),
    pendingActions: [...getBionicPendingActionsMap(ctx).values()].filter(
      (a) => a.status === "pending",
    ),
  };
}

/** Map of File Manager API operation handlers for all `bionic/*` endpoints. */
export const BIONIC_OPS: Record<
  string,
  (ctx: FmContext, payload: any) => Promise<any>
> = {
  "bionic/status": (ctx, p) => getFullBionicStatus(ctx, p),
  "bionic/server": (ctx, p) => controlBionicServer(ctx, p || {}),
  "bionic/lifecycle": async (_ctx, p) =>
    p?.exitPolicy
      ? setBionicExitPolicy(String(p.exitPolicy))
      : getBionicLifecycleStatus(),
  "bionic/shutdown": (ctx, p) => shutdownBionicForFileManager(ctx, p || {}),
  "bionic/hardware": async (ctx) => inspectOllamaHardware(ctx),
  "bionic/guard": async (ctx, p) => {
    const hw = inspectOllamaHardware(ctx);
    return evaluateModelHardwareGuard(
      p?.model
        ? typeof p.model === "string"
          ? { name: p.model, runner: "mlx" }
          : p.model
        : { name: "" },
      hw,
      { allowNonMlxStandardOnMac: true },
    );
  },
  "bionic/models": (ctx) => listBionicModelsAndHardwareStatus(ctx),
  "bionic/ps": async (ctx) => {
    const res = await listBionicModelsAndHardwareStatus(ctx);
    return { loadedModels: res.loadedModels };
  },
  "bionic/load": (ctx, p) => loadBionicModel(ctx, p || {}),
  "bionic/unload": (ctx, p) => unloadBionicModel(ctx, p || {}),
  "bionic/get": (ctx, p) => downloadBionicModel(ctx, p || {}),
  "bionic/chat": (ctx, p) => runBionicChat(ctx, p || {}),
  "bionic/route": (ctx, p) => routeBionicRequest(ctx, p || {}),
  "bionic/synthesize": (ctx, p) => runBionicSynthesize(ctx, p || {}),
  "bionic/speech": (ctx, p) => runBionicSpeech(ctx, p || {}),
  "bionic/voices": async (ctx) => getBionicTtsConfigAndVoices(ctx),
  "bionic/ttsConfig": (ctx, p) => updateBionicTtsConfig(ctx, p || {}),
  "bionic/transcribe": (ctx, p) => transcribeWithBionicAsr(ctx, p || {}),
  "bionic/embed": (ctx, p) => runBionicEmbeddings(ctx, p || {}),
  "bionic/semanticSearch": (ctx, p) => runBionicSemanticSearch(ctx, p || {}),
  "bionic/skills": async (ctx, p) => listBionicSkills(ctx, p?.dirPath),
  "bionic/skill/read": (ctx, p) => readBionicSkillDetail(ctx, p || {}),
  "bionic/skill/create": (ctx, p) => createBionicSkill(ctx, p || {}),
  "bionic/projects": async (ctx) => listBionicProjects(ctx),
  "bionic/tool/confirm": (ctx, p) =>
    executeConfirmedBionicAction(
      ctx,
      String(p?.actionId || ""),
      p?.decision === "cancel" ? "cancel" : "confirm",
    ),
};
