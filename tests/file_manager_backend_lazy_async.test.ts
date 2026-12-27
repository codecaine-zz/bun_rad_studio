import { describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { runAsyncSubprocess } from "../src/features/filemanager/fmAsyncSpawn";
import {
  createBoundedAudioCache,
  setBoundedMapEntry,
} from "../src/features/filemanager/fmAudioCache";
import { MAX_BIONIC_EMBEDDING_CACHE_ENTRIES } from "../src/features/filemanager/fmBionic";
import { createContext } from "../src/features/filemanager/fmCore";
import { cancelKindleSessionsForContext } from "../src/features/filemanager/fmKindle";
import {
  LAZY_BIONIC_OPS,
  LAZY_CODE_OPS,
  LAZY_CRYPTO_OPS,
  LAZY_DATABASE_OPS,
  LAZY_DATA_COMPARE_OPS,
  LAZY_DEV_OPS,
  LAZY_DOWNLOAD_OPS,
  LAZY_FIND_OPS,
  LAZY_GRAVEYARD_OPS,
  LAZY_IP_OPS,
  LAZY_KINDLE_OPS,
  LAZY_NET_OPS,
  LAZY_OLLAMA_OPS,
  LAZY_OPERATIONS,
  LAZY_PHONON_OPS,
  LAZY_RAD_OPS,
  LAZY_SD_OPS,
  LAZY_SECRETS_OPS,
  LAZY_SERVE_OPS,
  LAZY_SUBDOMAIN_OPS,
  LAZY_SYSINFO_OPS,
  LAZY_TASK_MANAGER_OPS,
  LAZY_TRANSCRIBE_OPS,
  LAZY_VAULT_OPS,
  LAZY_WATCH_OPS,
} from "../src/features/filemanager/fmLazyOps";
import {
  listPlaces,
  listPlacesAsync,
} from "../src/features/filemanager/fmList";
import { MAX_MODEL_SHOW_CACHE_ENTRIES } from "../src/features/filemanager/fmOllama";
import * as phonon from "../src/features/filemanager/fmPhonon";
import * as phononVoices from "../src/features/filemanager/fmPhononVoices";
import * as preview from "../src/features/filemanager/fmPreview";
import * as previewMobi from "../src/features/filemanager/fmPreviewMobi";
import { API_OPERATIONS } from "../src/features/filemanager/fmServer";
import { registerSysinfoDisposer } from "../src/features/filemanager/fmSysinfo";
import { MAX_TOOL_DETECT_CACHE_ENTRIES } from "../src/features/filemanager/fmToolDetect";

function tempCtx(platform: "darwin" | "linux" | "win32" = "darwin") {
  const dir = mkdtempSync(join(tmpdir(), "fm-backend-lazy-"));
  const ctx = createContext({
    home: dir,
    dataDir: join(dir, "data"),
    platform,
  });
  return {
    dir,
    ctx,
    cleanup: () => rmSync(dir, { recursive: true, force: true }),
  };
}

describe("fmLazyOps parity and lazy resolution", () => {
  test("matches every operation exported by all 24 cold subsystem modules", async () => {
    const checks: Array<[string, Record<string, unknown>, string, string]> = [
      [
        "fmPhonon",
        LAZY_PHONON_OPS,
        "../src/features/filemanager/fmPhonon",
        "PHONON_OPS",
      ],
      [
        "fmOllama",
        LAZY_OLLAMA_OPS,
        "../src/features/filemanager/fmOllama",
        "OLLAMA_OPS",
      ],
      [
        "fmBionic",
        LAZY_BIONIC_OPS,
        "../src/features/filemanager/fmBionic",
        "BIONIC_OPS",
      ],
      [
        "fmTranscribe",
        LAZY_TRANSCRIBE_OPS,
        "../src/features/filemanager/fmTranscribe",
        "TRANSCRIBE_OPS",
      ],
      [
        "fmKindle",
        LAZY_KINDLE_OPS,
        "../src/features/filemanager/fmKindle",
        "KINDLE_OPS",
      ],
      [
        "fmDbOps",
        LAZY_DATABASE_OPS,
        "../src/features/filemanager/fmDbOps",
        "databaseOperations",
      ],
      [
        "fmSysinfoOps",
        LAZY_SYSINFO_OPS,
        "../src/features/filemanager/fmSysinfoOps",
        "sysinfoOperations",
      ],
      [
        "fmTaskManagerOps",
        LAZY_TASK_MANAGER_OPS,
        "../src/features/filemanager/fmTaskManagerOps",
        "taskManagerOperations",
      ],
      [
        "fmRadOps",
        LAZY_RAD_OPS,
        "../src/features/filemanager/fmRadOps",
        "radOperations",
      ],
      [
        "fmCryptoOps",
        LAZY_CRYPTO_OPS,
        "../src/features/filemanager/fmCryptoOps",
        "cryptoOperations",
      ],
      [
        "fmIpOps",
        LAZY_IP_OPS,
        "../src/features/filemanager/fmIpOps",
        "ipOperations",
      ],
      [
        "fmNetOps",
        LAZY_NET_OPS,
        "../src/features/filemanager/fmNetOps",
        "netOperations",
      ],
      [
        "fmSubdomainsOps",
        LAZY_SUBDOMAIN_OPS,
        "../src/features/filemanager/fmSubdomainsOps",
        "subdomainOperations",
      ],
      [
        "fmSdOps",
        LAZY_SD_OPS,
        "../src/features/filemanager/fmSdOps",
        "sdOperations",
      ],
      [
        "fmFindOps",
        LAZY_FIND_OPS,
        "../src/features/filemanager/fmFindOps",
        "findOperations",
      ],
      [
        "fmWatchOps",
        LAZY_WATCH_OPS,
        "../src/features/filemanager/fmWatchOps",
        "watchOperations",
      ],
      [
        "fmDevOps",
        LAZY_DEV_OPS,
        "../src/features/filemanager/fmDevOps",
        "devOperations",
      ],
      [
        "fmServeOps",
        LAZY_SERVE_OPS,
        "../src/features/filemanager/fmServeOps",
        "serveOperations",
      ],
      [
        "fmSecretsOps",
        LAZY_SECRETS_OPS,
        "../src/features/filemanager/fmSecretsOps",
        "secretsOperations",
      ],
      [
        "fmVaultOps",
        LAZY_VAULT_OPS,
        "../src/features/filemanager/fmVaultOps",
        "vaultOperations",
      ],
      [
        "fmGraveyardOps",
        LAZY_GRAVEYARD_OPS,
        "../src/features/filemanager/fmGraveyardOps",
        "graveyardOperations",
      ],
      [
        "fmDownloadOps",
        LAZY_DOWNLOAD_OPS,
        "../src/features/filemanager/fmDownloadOps",
        "downloadOperations",
      ],
      [
        "fmDataCompare",
        LAZY_DATA_COMPARE_OPS,
        "../src/features/filemanager/fmDataCompare",
        "dataCompareOperations",
      ],
      [
        "fmCodeOps",
        LAZY_CODE_OPS,
        "../src/features/filemanager/fmCodeOps",
        "codeOperations",
      ],
    ];

    for (const [label, lazyGroup, modPath, exportName] of checks) {
      const mod = await import(modPath);
      const realKeys = Object.keys(mod[exportName]).sort();
      const lazyKeys = Object.keys(lazyGroup).sort();
      expect(lazyKeys, `${label} lazy key parity`).toEqual(realKeys);
    }

    const apiSet = new Set(API_OPERATIONS);
    for (const op of Object.keys(LAZY_OPERATIONS)) {
      expect(apiSet.has(op), `API_OPERATIONS contains ${op}`).toBe(true);
    }
  });

  test("resolves and executes a lazy handler cleanly", async () => {
    const { ctx, cleanup } = tempCtx();
    try {
      const res = (await LAZY_CRYPTO_OPS["crypto/uuid"]!(ctx, {
        text: "550e8400-e29b-41d4-a716-446655440000",
      })) as { version?: number | null; canonical?: string };
      expect(res.version).toBe(4);
      expect(res.canonical).toBe("550e8400-e29b-41d4-a716-446655440000");
    } finally {
      cleanup();
    }
  });
});

describe("runAsyncSubprocess", () => {
  test("captures stdout and stderr asynchronously", async () => {
    const res = await runAsyncSubprocess([
      process.execPath,
      "-e",
      'process.stdout.write("hello-out"); process.stderr.write("hello-err");',
    ]);
    expect(res.exitCode).toBe(0);
    expect(res.stdout).toBe("hello-out");
    expect(res.stderr).toBe("hello-err");
    expect(res.timedOut).toBe(false);
    expect(res.aborted).toBe(false);
    expect(res.truncatedStdout).toBe(false);
  });

  test("enforces timeoutMs and kills hung subprocess", async () => {
    const res = await runAsyncSubprocess(
      [process.execPath, "-e", "setTimeout(() => {}, 10000)"],
      { timeoutMs: 120 },
    );
    expect(res.timedOut).toBe(true);
    expect(res.exitCode).toBeNull();
  });

  test("enforces AbortSignal cancellation and pre-aborted signal", async () => {
    const pre = new AbortController();
    pre.abort();
    const preRes = await runAsyncSubprocess(
      [process.execPath, "-e", 'console.log("never")'],
      { signal: pre.signal },
    );
    expect(preRes.aborted).toBe(true);
    expect(preRes.stdout).toBe("");

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 100);
    try {
      const res = await runAsyncSubprocess(
        [process.execPath, "-e", "setTimeout(() => {}, 10000)"],
        { signal: ctrl.signal },
      );
      expect(res.aborted).toBe(true);
      expect(res.exitCode).toBeNull();
    } finally {
      clearTimeout(timer);
    }
  });

  test("bounds stdout collection to maxOutputBytes", async () => {
    const res = await runAsyncSubprocess(
      [process.execPath, "-e", 'process.stdout.write("a".repeat(2048))'],
      { maxOutputBytes: 128 },
    );
    expect(res.exitCode).toBe(0);
    expect(res.truncatedStdout).toBe(true);
    expect(res.stdoutBytes.byteLength).toBe(128);
  });
});

describe("fmAudioCache", () => {
  test("evicts least-recently-used entries, unlinks evicted files, and cleans up on dispose", async () => {
    const { dir, ctx, cleanup } = tempCtx();
    try {
      const cacheDir = join(dir, "audio-cache");
      const files = ["a", "b", "c", "d"].map((k) => {
        const p = join(dir, `${k}.wav`);
        writeFileSync(p, k);
        return { k, p };
      });
      const evicted: string[] = [];
      const cache = createBoundedAudioCache<{
        absPath: string;
        createdAt: number;
      }>({
        maxEntries: 2,
        dir: cacheDir,
        onEvict: (id) => evicted.push(id),
      });
      cache.attachDisposer(ctx);
      cache.attachDisposer(ctx); // duplicate attach must be a no-op
      expect(ctx.disposers.length).toBe(1);

      cache.set("a", { absPath: files[0]!.p, createdAt: Date.now() });
      cache.set("b", { absPath: files[1]!.p, createdAt: Date.now() });
      // Touch "a" so "b" becomes LRU
      expect(cache.get("a")?.absPath).toBe(files[0]!.p);
      cache.set("c", { absPath: files[2]!.p, createdAt: Date.now() });

      expect(cache.size).toBe(2);
      expect(cache.has("b")).toBe(false);
      expect(cache.has("a")).toBe(true);
      expect(cache.has("c")).toBe(true);
      expect(evicted).toEqual(["b"]);

      await Bun.sleep(30);
      expect(existsSync(files[1]!.p)).toBe(false);
      expect(existsSync(files[0]!.p)).toBe(true);

      // Run disposer: removes remaining tracked files synchronously
      ctx.disposers.splice(0).forEach((d) => d());
      expect(cache.size).toBe(0);
      expect(existsSync(files[0]!.p)).toBe(false);
      expect(existsSync(files[2]!.p)).toBe(false);
    } finally {
      cleanup();
    }
  });

  test("setBoundedMapEntry caps LRU maps accurately", () => {
    const map = new Map<string, number>();
    for (let i = 0; i < 10; i++) {
      setBoundedMapEntry(map, `k${i}`, i, 3);
    }
    expect(map.size).toBe(3);
    expect([...map.keys()]).toEqual(["k7", "k8", "k9"]);
  });
});

describe("monolith decomposition re-exports and cache bounds", () => {
  test("fmPreview re-exports fmPreviewMobi public helpers", () => {
    expect(preview.decompressPalmDocLz77).toBe(
      previewMobi.decompressPalmDocLz77,
    );
    expect(preview.isNonProseKindlePreview).toBe(
      previewMobi.isNonProseKindlePreview,
    );
    expect(typeof preview.inspectKindleMobiRich).toBe("function");
    expect(typeof previewMobi.inspectKindleMobiRich).toBe("function");
  });

  test("fmPhonon re-exports fmPhononVoices catalog and helpers", () => {
    expect(phonon.DEFAULT_PHONON_VOICES).toBe(
      phononVoices.DEFAULT_PHONON_VOICES,
    );
    expect(phonon.VOICE_CALIBRATION_SCRIPTS).toBe(
      phononVoices.VOICE_CALIBRATION_SCRIPTS,
    );
    expect(phonon.AUDIO_FORMAT_INFO).toBe(phononVoices.AUDIO_FORMAT_INFO);
    expect(phonon.VIDEO_FORMAT_INFO).toBe(phononVoices.VIDEO_FORMAT_INFO);
    expect(phonon.ALL_MEDIA_FORMAT_INFO).toBe(
      phononVoices.ALL_MEDIA_FORMAT_INFO,
    );
    expect(phonon.VIDEO_ASPECT_INFO).toBe(phononVoices.VIDEO_ASPECT_INFO);
    expect(phonon.VIDEO_THEME_INFO).toBe(phononVoices.VIDEO_THEME_INFO);
    expect(phonon.isPhononVideoFormat).toBe(phononVoices.isPhononVideoFormat);
  });

  test("cache caps match configured limits", () => {
    expect(MAX_MODEL_SHOW_CACHE_ENTRIES).toBe(128);
    expect(MAX_BIONIC_EMBEDDING_CACHE_ENTRIES).toBe(500);
    expect(MAX_TOOL_DETECT_CACHE_ENTRIES).toBe(256);
  });

  test("listPlacesAsync matches listPlaces shape", async () => {
    const { ctx, cleanup } = tempCtx("darwin");
    try {
      const syncRes = listPlaces(ctx);
      const asyncRes = await listPlacesAsync(ctx);
      expect(asyncRes.places).toEqual(syncRes.places);
      expect(asyncRes.platform).toBe(syncRes.platform);
      expect(asyncRes.home).toBe(syncRes.home);
      expect(asyncRes.drives.length).toBe(syncRes.drives.length);
    } finally {
      cleanup();
    }
  });

  test("disposer helpers handle non-windows and empty contexts cleanly", () => {
    const { ctx, cleanup } = tempCtx("win32");
    try {
      expect(cancelKindleSessionsForContext(ctx)).toBe(0);
      registerSysinfoDisposer(ctx);
      registerSysinfoDisposer(ctx); // idempotent
      expect(ctx.disposers.length).toBe(1);
    } finally {
      cleanup();
    }
  });
});
