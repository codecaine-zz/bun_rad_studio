/**
 * Lazy-loaded backend operation registry for heavy cold subsystems.
 *
 * Preserves the exact synchronous `API_OPERATIONS` key set at startup while
 * deferring module parsing and initialization until an operation or HTTP route
 * in that subsystem is actually invoked.
 */
import type { FmHandler } from "./fmCore";
import { FmError } from "./fmPaths";

type PhononModule = typeof import("./fmPhonon");
type OllamaModule = typeof import("./fmOllama");
type BionicModule = typeof import("./fmBionic");
type DbFrameModule = typeof import("./fmDbFrame");
type DbStateModule = typeof import("./fmDbState");

let loadedPhonon: PhononModule | null = null;
let pendingPhonon: Promise<PhononModule> | null = null;

let loadedOllama: OllamaModule | null = null;
let pendingOllama: Promise<OllamaModule> | null = null;

let loadedBionic: BionicModule | null = null;
let pendingBionic: Promise<BionicModule> | null = null;

let pendingDbFrame: Promise<DbFrameModule> | null = null;
let pendingDbState: Promise<DbStateModule> | null = null;

/** Lazily imports and caches `fmPhonon.ts`. */
export function loadPhononModule(): Promise<PhononModule> {
  if (loadedPhonon) return Promise.resolve(loadedPhonon);
  if (!pendingPhonon) {
    pendingPhonon = import("./fmPhonon").then((mod) => {
      loadedPhonon = mod;
      return mod;
    });
  }
  return pendingPhonon;
}

/** Returns `fmPhonon.ts` only if it has already been loaded. */
export function getLoadedPhononModule(): PhononModule | null {
  return loadedPhonon;
}

/** Lazily imports and caches `fmOllama.ts`. */
export function loadOllamaModule(): Promise<OllamaModule> {
  if (loadedOllama) return Promise.resolve(loadedOllama);
  if (!pendingOllama) {
    pendingOllama = import("./fmOllama").then((mod) => {
      loadedOllama = mod;
      return mod;
    });
  }
  return pendingOllama;
}

/** Returns `fmOllama.ts` only if it has already been loaded. */
export function getLoadedOllamaModule(): OllamaModule | null {
  return loadedOllama;
}

/** Lazily imports and caches `fmBionic.ts`. */
export function loadBionicModule(): Promise<BionicModule> {
  if (loadedBionic) return Promise.resolve(loadedBionic);
  if (!pendingBionic) {
    pendingBionic = import("./fmBionic").then((mod) => {
      loadedBionic = mod;
      return mod;
    });
  }
  return pendingBionic;
}

/** Returns `fmBionic.ts` only if it has already been loaded. */
export function getLoadedBionicModule(): BionicModule | null {
  return loadedBionic;
}

/** Lazily imports and caches `fmDbFrame.ts`. */
export function loadDbFrameModule(): Promise<DbFrameModule> {
  if (!pendingDbFrame) {
    pendingDbFrame = import("./fmDbFrame");
  }
  return pendingDbFrame;
}

/** Lazily imports and caches `fmDbState.ts`. */
export function loadDbStateModule(): Promise<DbStateModule> {
  if (!pendingDbState) {
    pendingDbState = import("./fmDbState");
  }
  return pendingDbState;
}

function createLazyGroup(
  opNames: readonly string[],
  loader: () => Promise<Record<string, FmHandler>>,
): Record<string, FmHandler> {
  let cachedOps: Record<string, FmHandler> | null = null;
  let pending: Promise<Record<string, FmHandler>> | null = null;
  const load = (): Promise<Record<string, FmHandler>> => {
    if (cachedOps) return Promise.resolve(cachedOps);
    if (!pending) {
      pending = loader()
        .then((ops) => {
          cachedOps = ops;
          return ops;
        })
        .catch((err) => {
          pending = null;
          throw err;
        });
    }
    return pending;
  };
  const group: Record<string, FmHandler> = {};
  for (const op of opNames) {
    group[op] = async (ctx, body) => {
      const ops = await load();
      const fn = Object.prototype.hasOwnProperty.call(ops, op)
        ? ops[op]
        : undefined;
      if (!fn) {
        throw new FmError("UNKNOWN_OPERATION", `Unknown operation: ${op}`);
      }
      return await fn(ctx, body);
    };
  }
  return group;
}

/** Lazy operation handlers for `fmPhonon.ts` (`PHONON_OPS`). */
export const LAZY_PHONON_OPS = createLazyGroup(
  [
    "phonon/status",
    "phonon/install",
    "phonon/voice",
    "phonon/lexicon",
    "phonon/podcast",
    "phonon/extract",
    "phonon/chunk",
    "phonon/speak",
    "phonon/custom-voices",
    "phonon/clone-voice",
    "phonon/delete-voice",
    "phonon/save",
    "phonon/audiobook",
    "phonon/video",
    "phonon/savetxt",
  ],
  () => loadPhononModule().then((m) => m.PHONON_OPS),
);

/** Lazy operation handlers for `fmOllama.ts` (`OLLAMA_OPS`). */
export const LAZY_OLLAMA_OPS = createLazyGroup(
  [
    "ollama/status",
    "ollama/installStatus",
    "ollama/install",
    "ollama/lifecycle",
    "ollama/shutdown",
    "ollama/hardware",
    "ollama/guard",
    "ollama/version",
    "ollama/tags",
    "ollama/show",
    "ollama/ps",
    "ollama/freeRam",
    "ollama/pull",
    "ollama/create",
    "ollama/copy",
    "ollama/push",
    "ollama/delete",
    "ollama/account",
    "ollama/decision",
    "ollama/speech",
    "ollama/voices",
    "ollama/chat",
    "ollama/generate",
    "ollama/embed",
    "ollama/semanticSearch",
    "ollama/webSearch",
    "ollama/webFetch",
    "ollama/tool/confirm",
    "ollama/tool/pending",
    "ollama/route",
  ],
  () => loadOllamaModule().then((m) => m.OLLAMA_OPS),
);

/** Lazy operation handlers for `fmBionic.ts` (`BIONIC_OPS`). */
export const LAZY_BIONIC_OPS = createLazyGroup(
  [
    "bionic/status",
    "bionic/server",
    "bionic/lifecycle",
    "bionic/shutdown",
    "bionic/hardware",
    "bionic/guard",
    "bionic/models",
    "bionic/ps",
    "bionic/load",
    "bionic/unload",
    "bionic/get",
    "bionic/chat",
    "bionic/route",
    "bionic/synthesize",
    "bionic/speech",
    "bionic/voices",
    "bionic/ttsConfig",
    "bionic/transcribe",
    "bionic/embed",
    "bionic/semanticSearch",
    "bionic/skills",
    "bionic/skill/read",
    "bionic/skill/create",
    "bionic/projects",
    "bionic/tool/confirm",
  ],
  () => loadBionicModule().then((m) => m.BIONIC_OPS),
);

/** Lazy operation handlers for `fmTranscribe.ts` (`TRANSCRIBE_OPS`). */
export const LAZY_TRANSCRIBE_OPS = createLazyGroup(
  [
    "transcribe/status",
    "transcribe/run",
    "transcribe/mic",
    "transcribe/format",
    "transcribe/save",
    "transcribe/install",
  ],
  () => import("./fmTranscribe").then((m) => m.TRANSCRIBE_OPS),
);

/** Lazy operation handlers for `fmKindle.ts` (`KINDLE_OPS`). */
export const LAZY_KINDLE_OPS = createLazyGroup(
  [
    "kindle/status",
    "kindle/windows",
    "kindle/capture-page",
    "kindle/start-capture",
    "kindle/session",
    "kindle/stop-capture",
  ],
  () => import("./fmKindle").then((m) => m.KINDLE_OPS),
);

/** Lazy operation handlers for `fmDbOps.ts` (`databaseOperations`). */
export const LAZY_DATABASE_OPS = createLazyGroup(
  [
    "db/overview",
    "db/shortcuts",
    "db/profile/save",
    "db/profile/delete",
    "db/profile/duplicate",
    "db/profile/favorite",
    "db/password/clear",
    "db/url/parse",
    "db/test",
    "db/effective",
    "db/engine/save",
    "db/ca/read",
    "db/sqlite/check",
    "db/detect",
    "db/detect/save",
    "db/detect/dismiss",
    "db/detect/restore",
    "db/detect/settings",
    "db/detect/update",
    "db/envfile/preview",
    "db/envfile/import",
    "db/studio/start",
    "db/studio/stop",
    "db/studio/restart",
    "db/studio/list",
    "db/studio/logs",
    "db/studio/browser",
    "db/studio/window",
    "db/sample/catalog",
    "db/sample/create",
    "db/import/check",
    "db/clone/inspect",
    "db/clone/preview",
    "db/clone/run",
    "db/macros/list",
    "db/macros/save",
    "db/macros/delete",
    "db/macros/duplicate",
    "db/macros/validate",
    "db/macros/convert",
    "db/macros/export",
    "db/macros/run",
  ],
  () => import("./fmDbOps").then((m) => m.databaseOperations),
);

/** Lazy operation handlers for `fmSysinfoOps.ts` (`sysinfoOperations`). */
export const LAZY_SYSINFO_OPS: Record<string, FmHandler> = (() => {
  const base = createLazyGroup(
    [
      "sysinfo/overview",
      "sysinfo/section",
      "sysinfo/probe",
      "sysinfo/diff",
      "sysinfo/export",
      "sysinfo/save",
    ],
    () => import("./fmSysinfoOps").then((m) => m.sysinfoOperations),
  );
  const wrapped: Record<string, FmHandler> = {};
  for (const [op, handler] of Object.entries(base)) {
    wrapped[op] = async (ctx, body) => {
      if (ctx.platform === "win32") {
        const mod = await import("./fmSysinfo");
        mod.registerSysinfoDisposer(ctx);
      }
      return await handler(ctx, body);
    };
  }
  return wrapped;
})();

/** Lazy operation handlers for `fmTaskManagerOps.ts` (`taskManagerOperations`). */
export const LAZY_TASK_MANAGER_OPS = createLazyGroup(
  [
    "tasks/list",
    "tasks/inspect",
    "tasks/action",
    "tasks/kill-port",
    "tasks/clean-dev",
    "tasks/export",
    "tasks/save",
  ],
  () => import("./fmTaskManagerOps").then((m) => m.taskManagerOperations),
);

/** Lazy operation handlers for `fmRadOps.ts` (`radOperations`). */
export const LAZY_RAD_OPS = createLazyGroup(
  ["rad/catalog", "rad/scaffold", "rad/run-snippet"],
  () => import("./fmRadOps").then((m) => m.radOperations),
);

/** Lazy operation handlers for `fmCryptoOps.ts` (`cryptoOperations`). */
export const LAZY_CRYPTO_OPS = createLazyGroup(
  [
    "crypto/info",
    "crypto/hash",
    "crypto/encrypt",
    "crypto/decrypt",
    "crypto/pwhash",
    "crypto/pwcheck",
    "crypto/pwcost",
    "crypto/entropy",
    "crypto/generate",
    "crypto/uuid",
    "crypto/color",
    "crypto/jwt",
    "crypto/encode",
    "crypto/filehash",
    "crypto/verify",
    "crypto/report",
    "crypto/savedigests",
  ],
  () => import("./fmCryptoOps").then((m) => m.cryptoOperations),
);

/** Lazy operation handlers for `fmIpOps.ts` (`ipOperations`). */
export const LAZY_IP_OPS = createLazyGroup(
  [
    "ip/lookup",
    "ip/myip",
    "ip/subnet",
    "ip/interfaces",
    "ip/bulk",
    "ip/incidr",
    "ip/split",
    "ip/formats",
    "ip/mask",
    "ip/openurl",
    "ip/save",
    "ip/loadlist",
  ],
  () => import("./fmIpOps").then((m) => m.ipOperations),
);

/** Lazy operation handlers for `fmNetOps.ts` (`netOperations`). */
export const LAZY_NET_OPS = createLazyGroup(
  [
    "net/presets",
    "net/probe",
    "net/scan",
    "net/tcpping",
    "net/status",
    "net/cancel",
    "net/dns",
    "net/tls",
    "net/activity",
    "net/clear",
    "net/save",
  ],
  () => import("./fmNetOps").then((m) => m.netOperations),
);

/** Lazy operation handlers for `fmSubdomainsOps.ts` (`subdomainOperations`). */
export const LAZY_SUBDOMAIN_OPS = createLazyGroup(
  [
    "subdomains/info",
    "subdomains/start",
    "subdomains/status",
    "subdomains/results",
    "subdomains/cancel",
    "subdomains/export",
    "subdomains/report",
    "subdomains/open",
    "subdomains/history",
    "subdomains/history/clear",
  ],
  () => import("./fmSubdomainsOps").then((m) => m.subdomainOperations),
);

/** Lazy operation handlers for `fmSdOps.ts` (`sdOperations`). */
export const LAZY_SD_OPS = createLazyGroup(
  [
    "sd/info",
    "sd/count",
    "sd/preview",
    "sd/diff",
    "sd/copydiff",
    "sd/savediff",
    "sd/savereport",
    "sd/apply",
    "sd/undo",
  ],
  () => import("./fmSdOps").then((m) => m.sdOperations),
);

/** Lazy operation handlers for `fmFindOps.ts` (`findOperations`). */
export const LAZY_FIND_OPS = createLazyGroup(
  [
    "find/copy",
    "find/move",
    "find/trash",
    "find/delete",
    "find/archive",
    "find/export",
    "find/exec",
    "find/chmod",
    "find/renameplan",
    "find/meta",
    "find/search",
    "find/cancel",
    "find/inspect",
    "find/sha256",
    "find/hex",
    "find/grep",
    "find/dupes",
    "find/largest",
    "find/extstats",
    "find/watch/start",
    "find/watch/poll",
    "find/watch/stop",
  ],
  () => import("./fmFindOps").then((m) => m.findOperations),
);

/** Lazy operation handlers for `fmWatchOps.ts` (`watchOperations`). */
export const LAZY_WATCH_OPS = createLazyGroup(
  [
    "watch/presets",
    "watch/start",
    "watch/stop",
    "watch/remove",
    "watch/run",
    "watch/kill",
    "watch/clear",
    "watch/state",
    "watch/list",
    "watch/export",
  ],
  () => import("./fmWatchOps").then((m) => m.watchOperations),
);

/** Lazy operation handlers for `fmDevOps.ts` (`devOperations`). */
export const LAZY_DEV_OPS = createLazyGroup(
  [
    "dev/meta",
    "dev/stats/start",
    "dev/disk/start",
    "dev/dupes/start",
    "dev/todo/start",
    "dev/job/poll",
    "dev/job/cancel",
    "dev/stats/files",
    "dev/export",
    "dev/export/save",
    "dev/snapshot/save",
    "dev/snapshot/list",
    "dev/snapshot/diff",
    "dev/snapshot/delete",
    "dev/project",
    "dev/git",
    "dev/env",
    "dev/semver",
  ],
  () => import("./fmDevOps").then((m) => m.devOperations),
);

/** Lazy operation handlers for `fmServeOps.ts` (`serveOperations`). */
export const LAZY_SERVE_OPS = createLazyGroup(
  [
    "serve/status",
    "serve/detect",
    "serve/start",
    "serve/stop",
    "serve/stopAll",
    "serve/log",
    "serve/open",
  ],
  () => import("./fmServeOps").then((m) => m.serveOperations),
);

/** Lazy operation handlers for `fmSecretsOps.ts` (`secretsOperations`). */
export const LAZY_SECRETS_OPS = createLazyGroup(
  [
    "secrets/status",
    "secrets/check-password",
    "secrets/generate",
    "secrets/benchmark",
    "secrets/copy-recovery",
    "secrets/save-recovery",
    "secrets/keyfile",
    "secrets/create",
    "secrets/unlock",
    "secrets/lock",
    "secrets/ping",
    "secrets/settings",
    "secrets/change-password",
    "secrets/rekey",
    "secrets/recovery",
    "secrets/device",
    "secrets/export-backup",
    "secrets/import-backup",
    "secrets/resolve",
    "secrets/audit",
    "secrets/destroy",
    "secrets/list",
    "secrets/facets",
    "secrets/get",
    "secrets/types",
    "secrets/reveal",
    "secrets/copy",
    "secrets/save",
    "secrets/delete",
    "secrets/restore",
    "secrets/empty-trash",
    "secrets/duplicate",
    "secrets/totp",
    "secrets/health",
    "secrets/breach",
    "secrets/import",
    "secrets/export-csv",
    "secrets/attach",
    "secrets/save-attachment",
    "secrets/remove-attachment",
    "secrets/open-url",
  ],
  () => import("./fmSecretsOps").then((m) => m.secretsOperations),
);

/** Lazy operation handlers for `fmVaultOps.ts` (`vaultOperations`). */
export const LAZY_VAULT_OPS = createLazyGroup(
  [
    "vault/encrypt",
    "vault/decrypt",
    "vault/inspect",
    "vault/status",
    "vault/cancel",
    "vault/passphrase",
    "vault/limits",
  ],
  () => import("./fmVaultOps").then((m) => m.vaultOperations),
);

/** Lazy operation handlers for `fmGraveyardOps.ts` (`graveyardOperations`). */
export const LAZY_GRAVEYARD_OPS = createLazyGroup(
  [
    "grave/status",
    "grave/list",
    "grave/check",
    "grave/bury",
    "grave/restore",
    "grave/decompose",
    "grave/verify",
    "grave/repair",
    "grave/preview",
  ],
  () => import("./fmGraveyardOps").then((m) => m.graveyardOperations),
);

/** Lazy operation handlers for `fmDownloadOps.ts` (`downloadOperations`). */
export const LAZY_DOWNLOAD_OPS = createLazyGroup(
  [
    "dl/list",
    "dl/probe",
    "dl/add",
    "dl/pause",
    "dl/resume",
    "dl/pauseAll",
    "dl/resumeAll",
    "dl/remove",
    "dl/clear",
    "dl/settings",
    "dl/reveal",
  ],
  () => import("./fmDownloadOps").then((m) => m.downloadOperations),
);

/** Lazy operation handlers for `fmDataCompare.ts` (`dataCompareOperations`). */
export const LAZY_DATA_COMPARE_OPS = createLazyGroup(
  ["data/compare", "text/compare"],
  () => import("./fmDataCompare").then((m) => m.dataCompareOperations),
);

/** Lazy operation handlers for `fmCodeOps.ts` (`codeOperations`). */
export const LAZY_CODE_OPS = createLazyGroup(
  [
    "code/read",
    "code/chunk",
    "code/save",
    "code/saveas",
    "code/stat",
    "code/files",
    "code/search",
    "code/git",
    "code/session",
    "code/presets/list",
    "code/presets/save",
    "code/presets/delete",
    "code/presets/reorder",
    "code/presets/default",
    "code/presets/ran",
    "code/presets/move",
    "code/presets/export",
    "code/presets/import",
    "code/root",
    "code/format",
    "code/prettify",
    "code/formatter",
  ],
  () => import("./fmCodeOps").then((m) => m.codeOperations),
);

/** Combined lazy operation table covering all 24 heavy cold backend subsystems. */
export const LAZY_OPERATIONS: Record<string, FmHandler> = {
  ...LAZY_FIND_OPS,
  ...LAZY_WATCH_OPS,
  ...LAZY_CRYPTO_OPS,
  ...LAZY_IP_OPS,
  ...LAZY_NET_OPS,
  ...LAZY_SD_OPS,
  ...LAZY_CODE_OPS,
  ...LAZY_VAULT_OPS,
  ...LAZY_DEV_OPS,
  ...LAZY_SERVE_OPS,
  ...LAZY_DATA_COMPARE_OPS,
  ...LAZY_SECRETS_OPS,
  ...LAZY_DATABASE_OPS,
  ...LAZY_GRAVEYARD_OPS,
  ...LAZY_SUBDOMAIN_OPS,
  ...LAZY_DOWNLOAD_OPS,
  ...LAZY_RAD_OPS,
  ...LAZY_TASK_MANAGER_OPS,
  ...LAZY_SYSINFO_OPS,
  ...LAZY_PHONON_OPS,
  ...LAZY_OLLAMA_OPS,
  ...LAZY_BIONIC_OPS,
  ...LAZY_TRANSCRIBE_OPS,
  ...LAZY_KINDLE_OPS,
};
